import { Player } from "../types/player";

export interface MergeResult {
  /** Everyone: the existing players in their order, then the new ones. */
  players: Player[];
  updated: number;
  added: number;
  /** Handles that several players share, so it is unclear who is who. */
  ambiguous: string[];
  /** Existing players that are not in the import. They are kept. */
  notInImport: Player[];
}

const keyOf = (player: Player) =>
  (player.values.handle ?? "").normalize("NFKC").trim().toLowerCase();

function countByHandle(players: Player[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const player of players) {
    const key = keyOf(player);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

// Updates players that have the same handle as an imported one and adds the
// others. Empty imported values never replace anything, so photos and texts
// that were added in the app are kept.
export function mergePlayers(
  existing: Player[],
  imported: Player[],
): MergeResult {
  const existingCounts = countByHandle(existing);
  const importedCounts = countByHandle(imported);
  const isKnown = (player: Player) => existingCounts.has(keyOf(player));
  const isAmbiguous = (player: Player) =>
    isKnown(player) &&
    (existingCounts.get(keyOf(player))! > 1 ||
      importedCounts.get(keyOf(player))! > 1);

  const updates = new Map(
    imported
      .filter((player) => isKnown(player) && !isAmbiguous(player))
      .map((player) => [keyOf(player), player]),
  );
  const added = imported.filter((player) => !isKnown(player));
  const ambiguous = new Map(
    imported
      .filter(isAmbiguous)
      .map((player) => [keyOf(player), player.values.handle]),
  );

  const merged = existing.map((player) => {
    const update = updates.get(keyOf(player));
    if (!update) return player;
    const filled = Object.entries(update.values).filter(([, value]) => value);
    return {
      ...player,
      values: { ...player.values, ...Object.fromEntries(filled) },
    };
  });

  return {
    players: [...merged, ...added],
    updated: updates.size,
    added: added.length,
    ambiguous: [...ambiguous.values()],
    notInImport: existing.filter((player) => !importedCounts.has(keyOf(player))),
  };
}
