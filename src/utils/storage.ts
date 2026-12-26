import { SavedEvent } from "../types/event";
import { createDefaultEvent } from "./defaultEvent";

const STORAGE_KEY = "player-card-generator:saved-event";

// Whether the latest save failed, exposed as a small store so the UI can warn
// that work would be lost on reload.
let saveFailed = false;
const saveStatusListeners = new Set<() => void>();

export function getSaveFailed(): boolean {
  return saveFailed;
}

export function subscribeToSaveStatus(listener: () => void): () => void {
  saveStatusListeners.add(listener);
  return () => {
    saveStatusListeners.delete(listener);
  };
}

function setSaveFailed(failed: boolean): void {
  if (failed === saveFailed) return;
  saveFailed = failed;
  saveStatusListeners.forEach((listener) => listener());
}

export function saveEventToStorage(event: SavedEvent): void {
  if (typeof window === "undefined") return;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(event));
    setSaveFailed(false);
  } catch (error) {
    setSaveFailed(true);
    console.error("Failed to save event to localStorage:", error);
  }
}

export function loadEventFromStorage(): SavedEvent | null {
  if (typeof window === "undefined") return null;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;

    const parsed = JSON.parse(stored);

    // Check if this is an old format event (version 1 or missing version)
    if (!parsed.version || parsed.version < 3) {
      return migrateEventToVersion3(parsed);
    }

    return {
      ...parsed,
      fonts: Array.isArray(parsed.fonts) ? parsed.fonts : [],
    };
  } catch (error) {
    console.error("Failed to load event from localStorage:", error);
    return null;
  }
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

export function clearEventFromStorage(): void {
  if (typeof window === "undefined") return;

  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error("Failed to clear event from localStorage:", error);
  }
}
