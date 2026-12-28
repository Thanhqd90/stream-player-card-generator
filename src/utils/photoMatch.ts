import { Player } from "../types/player";

export interface SkippedPhoto {
  fileName: string;
  reason: string;
}

interface PhotoMatches {
  // Files that fit the player, the best match first.
  matches: { player: Player; fileIndexes: number[] }[];
  skipped: SkippedPhoto[];
}

const stripExtension = (fileName: string): string =>
  fileName.replace(/\.[^./]+$/, "");

const exactKey = (name: string): string =>
  name.normalize("NFKC").trim().toLowerCase();

// File names cannot contain characters such as / or ", and people replace them
// with a dash, an underscore, a space or nothing. Ignoring all of those makes
// "Acid-Burn", "Acid_Burn" and "AcidBurn" match the handle "Acid/Burn".
const looseKey = (name: string): string =>
  exactKey(name).replace(/[\\/:*?"<>|\-_.'’\s]/g, "");

function groupBy(
  players: Player[],
  key: (name: string) => string,
): Map<string, Player[]> {
  const groups = new Map<string, Player[]>();
  for (const player of players) {
    const k = key(player.values.handle || "");
    if (k) groups.set(k, [...(groups.get(k) ?? []), player]);
  }
  return groups;
}

// Finds the player each photo belongs to. When that is not certain the photo
// is skipped with a reason: a missing photo is better than the wrong face.
export function matchPhotosToPlayers(
  fileNames: string[],
  players: Player[],
): PhotoMatches {
  const exact = groupBy(players, exactKey);
  const loose = groupBy(players, looseKey);
  const filesByPlayer = new Map<Player, number[]>();
  const skipped: SkippedPhoto[] = [];

  const assign = (fileIndex: number, found: Player[]) => {
    if (found.length > 1) {
      const names = [...new Set(found.map((p) => p.values.handle.trim()))];
      skipped.push({
        fileName: fileNames[fileIndex],
        reason:
          (names.length === 1
            ? `${found.length} players are called ${names[0]}`
            : `could be ${names.join(" or ")}`) +
          ", so add it by editing the right player",
      });
      return;
    }
    const [player] = found;
    filesByPlayer.set(player, [...(filesByPlayer.get(player) ?? []), fileIndex]);
  };

  // Exact names first, so a similar file never takes their place.
  const rest: number[] = [];
  fileNames.forEach((fileName, fileIndex) => {
    const found = exact.get(exactKey(stripExtension(fileName)));
    if (found) assign(fileIndex, found);
    else rest.push(fileIndex);
  });
  for (const fileIndex of rest) {
    const found = loose.get(looseKey(stripExtension(fileNames[fileIndex])));
    if (found) assign(fileIndex, found);
    else
      skipped.push({
        fileName: fileNames[fileIndex],
        reason: "no player has this handle, so rename the file to match",
      });
  }

  return {
    matches: Array.from(filesByPlayer, ([player, fileIndexes]) => ({
      player,
      fileIndexes,
    })),
    skipped,
  };
}

// Loads one photo per player. If several files fit, such as an iPhone's
// Alex.heic next to Alex.jpg, the first one that opens is used.
export async function loadPhotosForPlayers(
  fileNames: string[],
  players: Player[],
  load: (fileIndex: number) => Promise<string>,
): Promise<{
  updates: { playerId: string; dataUrl: string }[];
  skipped: SkippedPhoto[];
}> {
  const { matches, skipped } = matchPhotosToPlayers(fileNames, players);
  const updates: { playerId: string; dataUrl: string }[] = [];

  for (const { player, fileIndexes } of matches) {
    let usedFile: string | null = null;
    for (const fileIndex of fileIndexes) {
      const fileName = fileNames[fileIndex];
      if (usedFile) {
        skipped.push({
          fileName,
          reason: `${usedFile} was used for ${player.values.handle.trim()}`,
        });
        continue;
      }
      try {
        updates.push({ playerId: player.id, dataUrl: await load(fileIndex) });
        usedFile = fileName;
      } catch {
        skipped.push({ fileName, reason: "this image could not be opened" });
      }
    }
  }

  return { updates, skipped };
}
