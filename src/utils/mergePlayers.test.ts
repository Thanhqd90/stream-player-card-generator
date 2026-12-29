import { expect, test } from "vitest";
import { mergePlayers } from "./mergePlayers";

const player = (id: string, values: Record<string, string>) => ({ id, values });

test("players with the same handle are updated and keep their photo", () => {
  const result = mergePlayers(
    [
      player("1", { handle: "Ace", location: "Seatle", playerPhoto: "data:x" }),
      player("2", { handle: "Bee", location: "Boston" }),
    ],
    [
      player("a", { handle: " ACE ", location: "Seattle", playerPhoto: "" }),
      player("b", { handle: "Cat", location: "" }),
    ],
  );
  expect(result.players).toEqual([
    player("1", { handle: " ACE ", location: "Seattle", playerPhoto: "data:x" }),
    player("2", { handle: "Bee", location: "Boston" }),
    player("b", { handle: "Cat", location: "" }),
  ]);
  expect(result).toMatchObject({ updated: 1, ambiguous: [] });
  expect(result.notInImport.map(({ id }) => id)).toEqual(["2"]);
});

test("an empty cell does not remove what was typed in the app", () => {
  const { players } = mergePlayers(
    [player("1", { handle: "Ace", pronouns: "they/them" })],
    [player("a", { handle: "Ace", pronouns: "" })],
  );
  expect(players[0].values.pronouns).toBe("they/them");
});

test("players who share a handle are left alone and reported", () => {
  const existing = [
    player("1", { handle: "Twin", seed: "1" }),
    player("2", { handle: "twin", seed: "2" }),
    player("3", { handle: "Solo", seed: "3" }),
  ];
  const result = mergePlayers(existing, [
    player("a", { handle: "Twin", seed: "9" }),
    player("b", { handle: "Solo", seed: "8" }),
    player("c", { handle: "Solo", seed: "7" }),
  ]);
  expect(result.players).toEqual(existing);
  expect(result).toMatchObject({
    updated: 0,
    added: [],
    ambiguous: ["Twin", "Solo"],
    ambiguousCount: 3,
  });
  expect(result.notInImport).toEqual([]);
});

test("players without a handle, and new players who share one, are added", () => {
  const imported = [
    player("a", { handle: "" }),
    player("b", { handle: "Twin" }),
    player("c", { handle: "Twin" }),
  ];
  expect(mergePlayers([player("1", { handle: "" })], imported)).toMatchObject({
    updated: 0,
    added: imported,
    ambiguous: [],
  });
});

test("a player whose handle was corrected can be linked and keeps the photo", () => {
  const existing = [
    player("1", { handle: "Acee", playerPhoto: "data:x" }),
    player("2", { handle: "Bee" }),
  ];
  const imported = [player("a", { handle: "Ace" }), player("b", { handle: "Bee" })];
  const result = mergePlayers(existing, imported, { ace: "1" });
  expect(result.players).toEqual([
    player("1", { handle: "Ace", playerPhoto: "data:x" }),
    player("2", { handle: "Bee" }),
  ]);
  expect(result).toMatchObject({ updated: 2, added: [], notInImport: [] });
});

test("links that make no sense are ignored, so nobody is lost", () => {
  const existing = [player("1", { handle: "Old" }), player("2", { handle: "Bee" })];
  const imported = ["Bee", "New", "Newer", "Twin", "Twin"].map((handle, i) =>
    player(`i${i}`, { handle }),
  );
  // Bee is in the file, two new players claim Old, Twin is not unique.
  const links = { new: "1", newer: "1", twin: "1" };
  const result = mergePlayers(existing, imported, links);
  expect(result.players.map((p) => p.values.handle)).toEqual([
    "New", "Bee", "Newer", "Twin", "Twin",
  ]);
  expect(mergePlayers(existing, imported, { new: "2" }).added).toHaveLength(4);
});
