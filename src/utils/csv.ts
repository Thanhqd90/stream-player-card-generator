import Papa from "papaparse";
import { Player, FieldDefinition } from "../types/player";
import { createFieldId } from "./fieldIds";

export interface CsvTable {
  headers: string[];
  rows: Record<string, string>[];
  /** Columns that hold data but have no name, so they were left out. */
  unnamedColumns: number;
}

// What to do with a column: fill the field with this id, or one of these.
export const NEW_FIELD = "__new_field__";
export const SKIP_COLUMN = "__skip_column__";
export type ColumnTargets = Record<string, string>;

export function readCsv(csvContent: string): CsvTable {
  // Papa Parse's own header option invents names such as "_1" for empty header
  // cells, which spreadsheets often export, so the header row is read here.
  const { data } = Papa.parse<string[]>(csvContent, {
    skipEmptyLines: "greedy",
  });
  const [headerRow = [], ...body] = data;
  const names = headerRow.map((name) => name.trim());

  const columns: { header: string; index: number }[] = [];
  names.forEach((name, index) => {
    if (!name) return;
    let header = name;
    if (names.indexOf(name) !== index) {
      for (let n = 2; names.includes(header) || columns.some((c) => c.header === header); n++) {
        header = `${name} (${n})`;
      }
    }
    columns.push({ header, index });
  });

  if (columns.length === 0 || body.length === 0) {
    throw new Error(
      "The file has no players. It needs a row with column names and at least one row below it",
    );
  }

  const width = Math.max(...data.map((row) => row.length));
  const unnamedColumns = Array.from({ length: width }, (_, i) => i).filter(
    (i) => !names[i] && body.some((row) => row[i]?.trim()),
  ).length;

  return {
    headers: columns.map(({ header }) => header),
    rows: body.map((row) =>
      Object.fromEntries(
        columns.map(({ header, index }) => [header, row[index] ?? ""]),
      ),
    ),
    unnamedColumns,
  };
}

// Ignores case, spaces and punctuation: "Fun Fact", "funFact" and "fun_fact"
// are the same name.
const simplify = (name: string) =>
  name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") ||
  name.trim().toLowerCase();

// Finds the columns named after a field. Each field is matched at most once.
export function matchColumns(
  headers: string[],
  fields: FieldDefinition[],
): ColumnTargets {
  const targets: ColumnTargets = {};
  for (const header of headers) {
    const name = simplify(header);
    const field = fields.find(
      ({ id, label }) =>
        (simplify(id) === name || simplify(label) === name) &&
        !Object.values(targets).includes(id),
    );
    if (field) targets[header] = field.id;
  }
  return targets;
}

function readValue(raw: string | undefined, type: FieldDefinition["type"]) {
  const value = (raw ?? "").trim();
  // A spreadsheet can only hold a photo as a data URL, not as a file name.
  if (type === "image") return value.startsWith("data:image/") ? value : "";
  if (type === "textarea") return value.replace(/\\n/g, "\n");
  return value;
}

export function createPlayersFromCsv(
  { headers, rows }: CsvTable,
  targets: ColumnTargets,
  fields: FieldDefinition[],
): { players: Player[]; fields: FieldDefinition[]; skippedRows: number } {
  const allFields = [...fields];
  const columns: { header: string; field: FieldDefinition }[] = [];

  for (const header of headers) {
    const target = targets[header] ?? SKIP_COLUMN;
    if (target === SKIP_COLUMN) continue;

    let field = allFields.find(({ id }) => id === target);
    if (target === NEW_FIELD) {
      const isLong = rows.some((row) => {
        const value = row[header] ?? "";
        return value.includes("\n") || value.length > 60;
      });
      field = {
        id: createFieldId(header, allFields),
        label: header.trim(),
        type: isLong ? "textarea" : "text",
      };
      allFields.push(field);
    }
    if (field) columns.push({ header, field });
  }

  const required = allFields.filter((field) => field.required);
  const players: Player[] = [];
  for (const row of rows) {
    const values = Object.fromEntries(allFields.map(({ id }) => [id, ""]));
    for (const { header, field } of columns) {
      values[field.id] = readValue(row[header], field.type);
    }
    // Rows without a name or any content are notes or leftovers, not players.
    const mustHave = required.length > 0 ? required : allFields;
    if (mustHave.every(({ id }) => !values[id])) continue;
    players.push({ id: crypto.randomUUID(), values });
  }

  return {
    players,
    fields: allFields,
    skippedRows: rows.length - players.length,
  };
}
