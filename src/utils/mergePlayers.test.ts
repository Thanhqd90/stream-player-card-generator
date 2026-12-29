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
  expect(result).toMatchObject({ updated: 1, added: 1, ambiguous: [] });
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
  expect(result).toMatchObject({ updated: 0, added: 0, ambiguous: ["Twin", "Solo"] });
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
    added: 3,
    ambiguous: [],
  });
});
