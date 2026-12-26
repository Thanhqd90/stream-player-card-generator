import { saveAs } from "file-saver";
import { SavedEvent } from "../types/event";
import { generateEventJsonFileName } from "./fileNames";

export function downloadEventJson(event: SavedEvent): void {
  try {
    const jsonContent = JSON.stringify(event, null, 2);
    const blob = new Blob([jsonContent], { type: "application/json" });
    saveAs(blob, generateEventJsonFileName(event));
  } catch (error) {
    alert(
      `Export failed: ${error instanceof Error ? error.message : "Unknown error"}`,
    );
  }
}
