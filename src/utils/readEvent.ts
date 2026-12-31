import { SavedEvent } from "../types/event";
import { FieldDefinition, Player } from "../types/player";
import { TemplateElement } from "../types/template";
import { createDefaultEvent } from "./defaultEvent";
import { createFieldId } from "./fieldIds";

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Opens a file the operator picked. Throws a message for the operator.
export function parseEventFile(text: string): SavedEvent {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("this is not an event file, or it is incomplete.");
  }
  if (!isObject(data) || !Array.isArray(data.players)) {
    throw new Error("this is not an event file.");
  }
  if (!data.players.every(isObject)) {
    throw new Error("the event file is damaged.");
  }
  return readEvent(data);
}

// Turns stored or imported data into an event the app can work with. Events of
// older versions are converted, and missing or repeated ids are replaced, since
// the app tells players, fields and boxes apart by their id. Throws if there is
// too little to make an event of, so the original can be kept.
export function readEvent(data: unknown): SavedEvent {
  const saved = data as SavedEvent;
  // Version 1 had no fields and kept the values on the player itself. Version 2
  // already looked like today's, so its players must not be converted.
  const isOld = !saved.version || saved.version < 3;
  const event =
    isOld && !Array.isArray(saved.fields)
      ? migrateEventToVersion3(saved)
      : { ...saved, version: isOld ? 3 : saved.version };

  const { fields, template, players } = event;
  if (
    !Array.isArray(fields) ||
    !fields.every(isObject) ||
    !Array.isArray(players) ||
    !players.every(isObject) ||
    !isObject(template) ||
    !(Number(template.width) > 0 && Number(template.height) > 0) ||
    !Array.isArray(template.elements) ||
    !template.elements.every(isObject)
  ) {
    throw new Error("the event file is damaged.");
  }

  const { fields: separateFields, copies } = separateFieldIds(fields);
  return {
    ...event,
    id: event.id || crypto.randomUUID(),
    fields: separateFields,
    template: { ...template, elements: separateElementIds(template.elements) },
    players: separatePlayerIds(players).map((player) => ({
      ...player,
      values: readValues(player.values, copies),
    })),
    fonts: Array.isArray(event.fonts) ? event.fonts : [],
  };
}

// Fields that shared an id also shared one value, so each keeps a copy of it.
function separateFieldIds(fields: FieldDefinition[]) {
  const separate: FieldDefinition[] = [];
  const copies: { from: string; to: string }[] = [];
  for (const field of fields) {
    const label = String(field.label || field.id || "Field");
    const isTaken = separate.some(({ id }) => id === field.id);
    const id =
      field.id && !isTaken
        ? field.id
        : createFieldId(field.id || label, [...separate, ...fields]);
    if (isTaken) copies.push({ from: field.id, to: id });
    separate.push({ ...field, id, label });
  }
  return { fields: separate, copies };
}

function separatePlayerIds(players: Player[]): Player[] {
  const used = new Set<string>();
  return players.map((player) => {
    const id =
      player.id && !used.has(player.id) ? player.id : crypto.randomUUID();
    used.add(id);
    return { ...player, id };
  });
}

// The text of a fixed label depends on how its id starts, so that part stays.
function separateElementIds(elements: TemplateElement[]): TemplateElement[] {
  const used = new Set<string>();
  return elements.map((element) => {
    const id =
      element.id && !used.has(element.id)
        ? element.id
        : `${element.id || "element"}-${crypto.randomUUID()}`;
    used.add(id);
    return { ...element, id };
  });
}

function readValues(
  values: unknown,
  copies: { from: string; to: string }[],
): Record<string, string> {
  const texts = Object.fromEntries(
    Object.entries(isObject(values) ? values : {}).map(([id, value]) => [
      id,
      value === null || value === undefined ? "" : String(value),
    ]),
  );
  for (const { from, to } of copies) {
    if (from in texts) texts[to] = texts[from];
  }
  return texts;
}

function migrateEventToVersion3(oldEvent: any): SavedEvent {
  // Create new event structure
  const newEvent = createDefaultEvent();

  // Copy over basic properties
  newEvent.id = oldEvent.id || newEvent.id;
  newEvent.name = oldEvent.name || newEvent.name;
  newEvent.createdAt = oldEvent.createdAt || newEvent.createdAt;
  newEvent.updatedAt = oldEvent.updatedAt || new Date().toISOString();
  newEvent.selectedPlayerId = oldEvent.selectedPlayerId;

  // Convert old players to new format
  newEvent.players = (oldEvent.players || []).map((oldPlayer: any) => ({
    id: oldPlayer.id,
    values: {
      handle: oldPlayer.handle || "",
      pronouns: oldPlayer.pronouns || "",
      seed: oldPlayer.seed || "",
      location: oldPlayer.location || "",
      achievement1: oldPlayer.achievement1 || "",
      achievement2: oldPlayer.achievement2 || "",
      achievement3: oldPlayer.achievement3 || "",
      funFact: oldPlayer.funFact || "",
      playerPhoto: oldPlayer.playerPhoto || "",
    },
  }));

  // Preserve old template if available
  if (oldEvent.template && typeof oldEvent.template === "object") {
    newEvent.template = {
      ...newEvent.template,
      ...oldEvent.template,
      elements: oldEvent.template.elements || newEvent.template.elements,
    };
  }

  // Preserve imported fonts if present
  newEvent.fonts = Array.isArray(oldEvent.fonts) ? oldEvent.fonts : [];

  return newEvent;
}
