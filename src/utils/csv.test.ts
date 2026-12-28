import { expect, test } from "vitest";
import {
  createPlayersFromCsv,
  matchColumns,
  NEW_FIELD,
  readCsv,
  SKIP_COLUMN,
} from "./csv";
import { createDefaultEvent } from "./defaultEvent";

const { fields } = createDefaultEvent();

const importAll = (csv: string, targets = {}) => {
  const table = readCsv(csv);
  return createPlayersFromCsv(
    table,
    { ...matchColumns(table.headers, fields), ...targets },
    fields,
  );
};

test("columns can be named by field id or label, in any style", () => {
  expect(
    matchColumns(["HANDLE", "achievement1", "Achievement 2", "fun_fact", "Seed #", "Team"], fields),
  ).toEqual({
    HANDLE: "handle",
    achievement1: "achievement1",
    "Achievement 2": "achievement2",
    fun_fact: "funFact",
    "Seed #": "seed",
  });
});

test("two columns never fill the same field", () => {
  expect(matchColumns(["Fun Fact", "funFact"], fields)).toEqual({
    "Fun Fact": "funFact",
  });
});

test("columns become new fields or are left out, as chosen", () => {
  const result = importAll("Handle,Team,Bio,Email\nAce,Red,\"a\nb\",a@b.c", {
    Team: NEW_FIELD,
    Bio: NEW_FIELD,
    Email: SKIP_COLUMN,
  });
  expect(result.fields.slice(fields.length)).toEqual([
    { id: "team", label: "Team", type: "text" },
    { id: "bio", label: "Bio", type: "textarea" },
  ]);
  expect(result.players[0].values).toMatchObject({
    handle: "Ace",
    team: "Red",
    bio: "a\nb",
  });
  expect(JSON.stringify(result)).not.toContain("a@b.c");
});

test("rows without a handle are skipped and counted", () => {
  const result = importAll("Handle,Seed\nAce,1\n,2\n , \n");
  expect(result.players).toHaveLength(1);
  expect(result.skippedRows).toBe(1);
});

test("players are still imported when no field is required", () => {
  const optional = fields.map((field) => ({ ...field, required: false }));
  const table = readCsv("Handle\nAce");
  expect(
    createPlayersFromCsv(table, matchColumns(table.headers, optional), optional)
      .players,
  ).toHaveLength(1);
});

test("a photo file name is not mistaken for a photo", () => {
  const { players } = importAll("Handle,playerPhoto\nAce,ace.png");
  expect(players[0].values.playerPhoto).toBe("");
});

test("an empty file is explained", () => {
  expect(() => readCsv("Handle,Seed\n")).toThrow("The file has no players");
});

test("columns without a name are left out, and reported when they hold data", () => {
  const empty = readCsv("Handle,Seed,,,\nAce,1,,,");
  expect(empty.headers).toEqual(["Handle", "Seed"]);
  expect(empty.unnamedColumns).toBe(0);

  const withData = readCsv("Handle,,_1, \nAce,note,real,");
  expect(withData.headers).toEqual(["Handle", "_1"]);
  expect(withData.rows).toEqual([{ Handle: "Ace", _1: "real" }]);
  expect(withData.unnamedColumns).toBe(1);
});

test("columns with the same name are kept apart", () => {
  const table = readCsv("Handle,Win,Win,Win (2)\nAce,a,b,c");
  expect(table.headers).toEqual(["Handle", "Win", "Win (3)", "Win (2)"]);
  expect(table.rows[0]).toEqual({
    Handle: "Ace",
    Win: "a",
    "Win (3)": "b",
    "Win (2)": "c",
  });
});
