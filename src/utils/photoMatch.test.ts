import { expect, test } from "vitest";
import { loadPhotosForPlayers, matchPhotosToPlayers } from "./photoMatch";

const players = (...handles: string[]) =>
  handles.map((handle, i) => ({ id: `p${i}`, values: { handle } }));
const match = (files: string[], ...handles: string[]) => {
  const { matches, skipped } = matchPhotosToPlayers(files, players(...handles));
  return {
    found: Object.fromEntries(
      matches.map((m) => [files[m.fileIndexes[0]], m.player.values.handle]),
    ),
    skipped: Object.fromEntries(skipped.map((s) => [s.fileName, s.reason])),
  };
};

test("capitals, outer spaces and accents typed another way do not matter", () => {
  expect(match(["janedoe.PNG", "Zoe\u0308.jpg"], " JaneDoe ", "Zo\u00eb").found).toEqual({
    "janedoe.PNG": " JaneDoe ",
    "Zoe\u0308.jpg": "Zo\u00eb",
  });
});

test("characters that file names cannot contain may be replaced or left out", () => {
  for (const file of ["Acid-Burn.jpg", "Acid_Burn.jpg", "Acid Burn.jpg", "AcidBurn.jpg"])
    expect(match([file], "Acid/Burn", "Other").found).toEqual({ [file]: "Acid/Burn" });
  expect(match(["The -Ace-.jpg"], 'The "Ace"').found).toEqual({ "The -Ace-.jpg": 'The "Ace"' });
});

test("an exact name wins over a similar one, in any order", () => {
  const files = ["AB.jpg", "A-B.jpg"];
  expect(match(files, "A-B", "AB").found).toEqual({ "AB.jpg": "AB", "A-B.jpg": "A-B" });
  expect(match(["A_B.jpg", "A-B.jpg"], "A-B").found).toEqual({ "A-B.jpg": "A-B" });
});

test("a photo that could belong to more than one player is skipped", () => {
  expect(match(["Alex.jpg"], "Alex", "alex")).toMatchObject({ found: {} });
  expect(match(["Alex.jpg"], "Alex", "Alex").skipped["Alex.jpg"]).toContain("2 players are called Alex");
  expect(match(["A B.jpg"], "A/B", "A-B").skipped["A B.jpg"]).toContain("could be A/B or A-B");
});

test("files without a player, and handles without letters, never match", () => {
  expect(match(["team photo.jpg", "---.jpg"], "Ace", "???", "")).toEqual({
    found: {},
    skipped: {
      "team photo.jpg": expect.stringContaining("no player has this handle"),
      "---.jpg": expect.stringContaining("no player has this handle"),
    },
  });
});

test("when one file cannot be opened, the next one for that player is used", async () => {
  const files = ["Alex.heic", "Alex.jpg", "Alex.png"];
  const { updates, skipped } = await loadPhotosForPlayers(files, players("Alex"), async (i) => {
    if (files[i].endsWith(".heic")) throw new Error("not supported");
    return files[i];
  });
  expect(updates).toEqual([{ playerId: "p0", dataUrl: "Alex.jpg" }]);
  expect(skipped).toEqual([
    { fileName: "Alex.heic", reason: "this image could not be opened" },
    { fileName: "Alex.png", reason: "Alex.jpg was used for Alex" },
  ]);
});
