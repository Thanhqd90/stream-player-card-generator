import React, { useState, useRef } from "react";
import {
  ColumnTargets,
  createPlayersFromCsv,
  CsvTable,
  matchColumns,
  NEW_FIELD,
  readCsv,
  SKIP_COLUMN,
} from "../utils/csv";
import { Player, FieldDefinition } from "../types/player";
import { themeClasses } from "../utils/themeClasses";

interface CsvImporterProps {
  fields: FieldDefinition[];
  onImportPlayers: (players: Player[], fields: FieldDefinition[]) => void;
}

const CsvImporter: React.FC<CsvImporterProps> = ({
  fields,
  onImportPlayers,
}) => {
  const [isImporting, setIsImporting] = useState(false);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // A file with columns that match no field, waiting for the operator.
  const [pendingTable, setPendingTable] = useState<CsvTable | null>(null);
  const [choices, setChoices] = useState<ColumnTargets>({});

  const importTable = (table: CsvTable, targets: ColumnTargets) => {
    const result = createPlayersFromCsv(table, targets, fields);
    const { players, skippedRows } = result;
    if (players.length === 0) {
      setImportMessage(
        "Import failed: no row has a value in the required columns.",
      );
      return;
    }

    onImportPlayers(players, result.fields);
    setPendingTable(null);
    const newFields = result.fields.slice(fields.length);
    setImportMessage(
      [
        `Successfully imported ${players.length} player${players.length === 1 ? "" : "s"}.`,
        newFields.length > 0 &&
          `New fields: ${newFields.map((field) => field.label).join(", ")}. Add them to the card in the Template Editor.`,
        skippedRows > 0 &&
          `${skippedRows} row${skippedRows === 1 ? " was" : "s were"} skipped because the required fields are empty.`,
        table.unnamedColumns > 0 &&
          `${table.unnamedColumns} column${table.unnamedColumns === 1 ? "" : "s"} without a name in the first row ${table.unnamedColumns === 1 ? "was" : "were"} left out.`,
      ]
        .filter(Boolean)
        .join(" "),
    );
  };

  const matched = pendingTable
    ? matchColumns(pendingTable.headers, fields)
    : {};
  const unmatchedHeaders =
    pendingTable?.headers.filter((header) => !(header in matched)) ?? [];
  const targets: ColumnTargets = {
    ...Object.fromEntries(
      unmatchedHeaders.map((header) => [header, choices[header] ?? NEW_FIELD]),
    ),
    ...matched,
  };
  const usedFieldIds = Object.values(targets);
  const missingFields = fields.filter(
    (field) => field.required && !usedFieldIds.includes(field.id),
  );

  const handleFileSelect = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    setImportMessage(null);
    setPendingTable(null);
    setChoices({});

    try {
      const table = readCsv(await file.text());
      const known = matchColumns(table.headers, fields);
      const isComplete =
        table.headers.every((header) => header in known) &&
        fields.every(
          (field) =>
            !field.required || Object.values(known).includes(field.id),
        );
      if (isComplete) {
        importTable(table, known);
      } else {
        setPendingTable(table);
      }
    } catch (error) {
      setImportMessage(
        `Import failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    } finally {
      setIsImporting(false);
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const downloadSampleCsv = () => {
    const headers = fields.map((f) => f.label);
    const sampleRow = fields.map((f) => {
      switch (f.id) {
        case "handle":
          return "PlayerOne";
        case "pronouns":
          return "they/them";
        case "seed":
          return "01";
        case "location":
          return "New York";
        case "achievement1":
          return "Champion 2023";
        case "achievement2":
          return "Speedrunner";
        case "achievement3":
          return "Community Favorite";
        case "funFact":
          return "Loves rhythm games!\nPlays every day.";
        case "playerPhoto":
          return ""; // Empty for images
        default:
          if (f.type === "number") {
            return "1";
          } else if (f.type === "image") {
            return "";
          } else if (f.type === "textarea") {
            return "Sample text content";
          } else {
            return `Sample ${f.label}`;
          }
      }
    });

    const sampleData = [headers, sampleRow];

    const csvContent = sampleData
      .map((row) => row.map((cell) => `"${cell}"`).join(","))
      .join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.download = "sample-players.csv";
    link.click();

    URL.revokeObjectURL(url);
  };

  return (
    <div className={`${themeClasses.panel} rounded-lg shadow-md p-6`}>
      <h3 className="text-lg font-semibold mb-4 text-slate-950 dark:text-slate-100">
        Import Players from CSV
      </h3>

      <div className="space-y-4">
        <div>
          <label
            htmlFor="csv-file"
            className={`block text-sm font-medium mb-2 ${themeClasses.label}`}
          >
            Select CSV File
          </label>
          <input
            ref={fileInputRef}
            type="file"
            id="csv-file"
            accept=".csv"
            onChange={handleFileSelect}
            disabled={isImporting}
            className={`block w-full text-sm text-slate-500 dark:text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 dark:file:bg-blue-900/20 file:text-blue-700 dark:file:text-blue-300 hover:file:bg-blue-100 dark:hover:file:bg-blue-800/30 disabled:opacity-50 ${themeClasses.input}`}
          />
          <p className={`mt-1 text-sm ${themeClasses.muted}`}>
            The first row must hold the column names. Columns that match your
            fields are filled in, and you choose what happens to the others.
          </p>
        </div>

        {pendingTable && (
          <div className="space-y-3 rounded-md border border-slate-200 p-3 dark:border-slate-700">
            <p className={`text-sm ${themeClasses.label}`}>
              {Object.keys(matched).length} of {pendingTable.headers.length}{" "}
              columns match your fields. Choose what to do with the others:
            </p>
            {unmatchedHeaders.map((header) => {
              const example = pendingTable.rows
                .map((row) => row[header]?.trim())
                .find(Boolean);
              return (
                <label
                  key={header}
                  className={`block text-sm ${themeClasses.label}`}
                >
                  <span className="font-medium">{header}</span>
                  <span className={`ml-2 ${themeClasses.muted}`}>
                    {example ? `e.g. ${example.slice(0, 40)}` : "empty column"}
                  </span>
                  <select
                    aria-label={`Column "${header}"`}
                    value={targets[header]}
                    onChange={(e) =>
                      setChoices({ ...choices, [header]: e.target.value })
                    }
                    className={`mt-1 w-full rounded px-2 py-1 ${themeClasses.input}`}
                  >
                    <option value={NEW_FIELD}>
                      New field &quot;{header.trim()}&quot;
                    </option>
                    <option value={SKIP_COLUMN}>Do not import</option>
                    {fields
                      .filter(
                        (field) =>
                          field.type !== "image" &&
                          (field.id === targets[header] ||
                            !usedFieldIds.includes(field.id)),
                      )
                      .map((field) => (
                        <option key={field.id} value={field.id}>
                          {field.label}
                        </option>
                      ))}
                  </select>
                </label>
              );
            })}
            {missingFields.length > 0 && (
              <p className="text-sm text-red-700 dark:text-red-300">
                Choose which column holds:{" "}
                {missingFields.map((field) => field.label).join(", ")}
              </p>
            )}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => importTable(pendingTable, targets)}
                disabled={missingFields.length > 0}
                className={`rounded px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${themeClasses.button.primary}`}
              >
                Import {pendingTable.rows.length} player
                {pendingTable.rows.length === 1 ? "" : "s"}
              </button>
              <button
                type="button"
                onClick={() => setPendingTable(null)}
                className={`rounded px-4 py-2 text-sm ${themeClasses.button.secondary}`}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {isImporting && (
          <div className={`flex items-center text-blue-600 dark:text-blue-400`}>
            <svg
              className="animate-spin -ml-1 mr-3 h-5 w-5"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              ></circle>
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              ></path>
            </svg>
            Importing players...
          </div>
        )}

        {importMessage && (
          <div
            className={`p-3 rounded-md ${
              importMessage.includes("failed") ||
              importMessage.includes("error")
                ? "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800"
                : "bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300 border border-green-200 dark:border-green-800"
            }`}
          >
            {importMessage}
          </div>
        )}

        <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
          <button
            onClick={downloadSampleCsv}
            className={`text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 text-sm font-medium underline`}
          >
            Download sample CSV file
          </button>
        </div>
      </div>
    </div>
  );
};

export default CsvImporter;
