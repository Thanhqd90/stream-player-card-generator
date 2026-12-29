import { Player } from "../types/player";

export interface MergeResult {
  /** Everyone: the existing players in their order, then the new ones. */
  players: Player[];
  updated: number;
  /** Imported players who are not in the event yet. */
  added: Player[];
  /** Handles that several players share, so it is unclear who is who. */
  ambiguous: string[];
  /** Imported players that are left out because of that. */
  ambiguousCount: number;
  /** Existing players that are not in the import. They are kept. */
  notInImport: Player[];
}

/** The same for handles that only differ in case or spaces around them. */
export const handleKey = (player: Player) =>
  (player.values.handle ?? "").normalize("NFKC").trim().toLowerCase();

function countByHandle(players: Player[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const player of players) {
    const key = handleKey(player);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

// Updates players that have the same handle as an imported one and adds the
// others. Empty imported values never replace anything, so photos and texts
// that were added in the app are kept. `links` holds the ids of existing players
// whose handle was corrected, by the key of their new handle.
export function mergePlayers(
  existing: Player[],
  imported: Player[],
  links: Record<string, string> = {},
): MergeResult {
  const existingCounts = countByHandle(existing);
  const importedCounts = countByHandle(imported);
  const isKnown = (player: Player) => existingCounts.has(handleKey(player));
  const isAmbiguous = (player: Player) =>
    isKnown(player) &&
    (existingCounts.get(handleKey(player))! > 1 ||
      importedCounts.get(handleKey(player))! > 1);

  const updates = new Map(
    imported
      .filter((player) => isKnown(player) && !isAmbiguous(player))
      .map((player) => [handleKey(player), player]),
  );
  const linked = new Map<string, Player>();
  const added = imported.filter((player) => {
    const key = handleKey(player);
    if (isKnown(player)) return false;
    const target = existing.find(({ id }) => id === links[key]);
    if (
      !target ||
      importedCounts.has(handleKey(target)) ||
      linked.has(target.id) ||
      importedCounts.get(key)! > 1
    ) {
      return true;
    }
    linked.set(target.id, player);
    return false;
  });
  const ambiguousPlayers = imported.filter(isAmbiguous);
  const ambiguous = new Map(
    ambiguousPlayers.map((player) => [handleKey(player), player.values.handle]),
  );

  const merged = existing.map((player) => {
    const update = linked.get(player.id) ?? updates.get(handleKey(player));
    if (!update) return player;
    const filled = Object.entries(update.values).filter(([, value]) => value);
    return {
      ...player,
      values: { ...player.values, ...Object.fromEntries(filled) },
    };
  });

  return {
    players: [...merged, ...added],
    updated: updates.size + linked.size,
    added,
    ambiguous: [...ambiguous.values()],
    ambiguousCount: ambiguousPlayers.length,
    notInImport: existing.filter(
      (player) => !importedCounts.has(handleKey(player)) && !linked.has(player.id),
    ),
  };
}
