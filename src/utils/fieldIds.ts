import { FieldDefinition } from "../types/player";

// An id for a new field that no other field uses.
export function createFieldId(
  label: string,
  fields: FieldDefinition[],
): string {
  const base = label.trim().toLowerCase().replace(/\s+/g, "_");
  let id = base;
  for (let n = 2; fields.some((field) => field.id === id); n++) {
    id = `${base}_${n}`;
  }
  return id;
}
