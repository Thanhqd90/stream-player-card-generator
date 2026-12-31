import { expect, test } from "vitest";
import { createDefaultEvent } from "./defaultEvent";
import { parseEventFile, readEvent } from "./readEvent";

const current = (changes: object) => ({ ...createDefaultEvent(), ...changes });

test("a complete event is left as it is", () => {
  const event = current({
    players: [{ id: "1", values: { handle: "Ace" } }],
    selectedPlayerId: "1",
    exportScale: 1,
  });
  expect(readEvent(event)).toEqual(event);
});

test("players without an id, or with the same one, can be told apart", () => {
  const { id, players } = readEvent(
    current({
      id: undefined,
      players: [
        { values: { handle: "Ace" } },
        { id: "1", values: { handle: "Bee" } },
        { id: "1", values: { handle: "Cat" } },
      ],
    }),
  );
  expect(id).toBeTruthy();
  expect(players.map((p) => p.values.handle)).toEqual(["Ace", "Bee", "Cat"]);
  expect(players[1].id).toBe("1");
  expect(new Set(players.map((p) => p.id)).size).toBe(3);
  expect(players.every((p) => p.id)).toBe(true);
});

test("fields that shared an id get their own, and both keep the value", () => {
  const event = createDefaultEvent();
  const team = { id: "team", label: "Team", type: "text" as const };
  const { fields, players } = readEvent({
    ...event,
    fields: [...event.fields, team, team],
    players: [{ id: "1", values: { handle: "Ace", team: "Red" } }],
  });
  const ids = fields.slice(-2).map((field) => field.id);
  expect(ids[0]).toBe("team");
  expect(ids[1]).not.toBe("team");
  expect(ids.map((id) => players[0].values[id])).toEqual(["Red", "Red"]);
});

test("numbers and empty values become text", () => {
  const { players } = readEvent(
    current({ players: [{ id: "1", values: { seed: 5, location: null } }] }),
  );
  expect(players[0].values).toEqual({ seed: "5", location: "" });
});

test("copied boxes get their own id, which still starts with the old one", () => {
  const event = createDefaultEvent();
  const label = event.template.elements.find((e) => e.id === "location-label")!;
  const { template } = readEvent({
    ...event,
    template: { ...event.template, elements: [label, label] },
  });
  expect(template.elements[0].id).toBe("location-label");
  expect(template.elements[1].id).toMatch(/^location-label.+/);
});

test("a file from the first version of the app opens", () => {
  const event = parseEventFile(
    JSON.stringify({ version: 1, name: "Old", players: [{ handle: "Ace" }] }),
  );
  expect(event.name).toBe("Old");
  expect(event.players[0].values.handle).toBe("Ace");
  expect(event.players[0].id).toBeTruthy();
});

test.each([2, undefined])(
  "an event that already has fields keeps all its data, with version %s",
  (version) => {
    const event = createDefaultEvent();
    const saved = {
      ...event,
      version,
      fonts: undefined,
      fields: [...event.fields, { id: "team", label: "Team", type: "text" }],
      players: [{ id: "1", values: { handle: "Ace", team: "Red" } }],
    };
    expect(parseEventFile(JSON.stringify(saved))).toEqual({
      ...saved,
      version: 3,
      fonts: [],
    });
  },
);

test.each([
  ["not JSON", "Handle,Seed"],
  ["empty", "null"],
  ["a list", "[]"],
  ["other JSON", '{"name":"package","version":"1.0.0"}'],
  ["no design", JSON.stringify(current({ template: undefined }))],
  ["broken design", JSON.stringify(current({ template: { elements: {} } }))],
  ["no card size", JSON.stringify(current({ template: { elements: [] } }))],
  ["old, broken players", '{"version":1,"players":[null]}'],
  ["broken players", JSON.stringify(current({ players: [null] }))],
])("a file that is no event is refused: %s", (_, text) => {
  expect(() => parseEventFile(text)).toThrow(/event file/);
});
