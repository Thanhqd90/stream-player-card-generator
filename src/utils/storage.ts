import { SavedEvent } from "../types/event";
import { readRecord, writeRecord } from "./eventDb";
import { readEvent } from "./readEvent";

const EVENT_KEY = "saved-event";
// Where events were saved before IndexedDB. Read once to migrate, never changed,
// so the old copy stays available as a backup.
const LEGACY_STORAGE_KEY = "player-card-generator:saved-event";

// Exposed as a small store so the UI can warn that work would be lost on reload.
export type SaveStatus = "ok" | "save-failed" | "load-failed";

let saveStatus: SaveStatus = "ok";
const saveStatusListeners = new Set<() => void>();

export function getSaveStatus(): SaveStatus {
  return saveStatus;
}

export function subscribeToSaveStatus(listener: () => void): () => void {
  saveStatusListeners.add(listener);
  return () => {
    saveStatusListeners.delete(listener);
  };
}

function setSaveStatus(status: SaveStatus): void {
  if (status === saveStatus) return;
  saveStatus = status;
  saveStatusListeners.forEach((listener) => listener());
}

let pendingEvent: SavedEvent | null = null;
let isWriting = false;

// Writes one event at a time. Changes made during a write are combined, so
// dragging an element does not queue hundreds of copies of every photo.
export async function saveEventToStorage(event: SavedEvent): Promise<void> {
  // The saved event could not be read, so it must not be overwritten.
  if (saveStatus === "load-failed") return;

  pendingEvent = event;
  if (isWriting) return;

  isWriting = true;
  while (pendingEvent) {
    const next: SavedEvent = pendingEvent;
    pendingEvent = null;
    try {
      await writeRecord(EVENT_KEY, next);
      setSaveStatus("ok");
    } catch (error) {
      setSaveStatus("save-failed");
      console.error("Failed to save event:", error);
    }
  }
  isWriting = false;
}

// True while a change exists only in this tab: still being written, or not
// storable at all.
export function hasUnsavedChanges(): boolean {
  return isWriting || saveStatus !== "ok";
}

export async function loadEventFromStorage(): Promise<SavedEvent | null> {
  try {
    const saved = await readRecord(EVENT_KEY);
    setSaveStatus("ok");
    if (saved === undefined) return loadLegacyEvent();

    try {
      return readEvent(saved);
    } catch (error) {
      console.error("Saved event is damaged, keeping a copy:", error);
      await writeRecord(`damaged-event-${Date.now()}`, saved);
      return null;
    }
  } catch (error) {
    setSaveStatus("load-failed");
    console.error("Failed to load event:", error);
    return loadLegacyEvent();
  }
}

function loadLegacyEvent(): SavedEvent | null {
  try {
    const stored = localStorage.getItem(LEGACY_STORAGE_KEY);
    return stored ? readEvent(JSON.parse(stored)) : null;
  } catch (error) {
    console.error("Failed to load event from localStorage:", error);
    return null;
  }
}
