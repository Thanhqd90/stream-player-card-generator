import { SavedEvent } from "../types/event";
import { createDefaultEvent } from "./defaultEvent";
import { readRecord, writeRecord } from "./eventDb";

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
      return normalizeEvent(saved);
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
    return stored ? normalizeEvent(JSON.parse(stored)) : null;
  } catch (error) {
    console.error("Failed to load event from localStorage:", error);
    return null;
  }
}

function normalizeEvent(saved: unknown): SavedEvent {
  const event = saved as SavedEvent;
  // Old format event (version 1 or missing version)
  if (!event.version || event.version < 3) {
    return migrateEventToVersion3(event);
  }
  return { ...event, fonts: Array.isArray(event.fonts) ? event.fonts : [] };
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
