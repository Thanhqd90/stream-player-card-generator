import { expect, test } from "vitest";
import { dedupeFileName, generatePlayerCardFileName } from "./fileNames";

// The names of the cards in a ZIP, in the order of the players.
const namesFor = (...handles: string[]) => {
  const used = new Set<string>();
  return handles.map((handle) =>
    dedupeFileName(generatePlayerCardFileName(handle), used),
  );
};

test("no two cards share a name on Windows, where Ace and ace are the same", () => {
  const names = namesFor("Ace", "ace", "ACE", "Ace", "Bee");
  expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(5);
});

test("the first card keeps its plain name and capitals", () => {
  expect(namesFor("Ace", "Bee")).toEqual(["Ace.png", "Bee.png"]);
});

test("a number that is already someone's handle is not used twice", () => {
  const names = namesFor("Ace", "ace-2", "ACE", "ace_2", "Ace (2)", "ace");
  expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(6);
});
