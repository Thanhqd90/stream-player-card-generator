import { useEffect, useState } from "react";
import { Player } from "../types/player";
import { SavedEvent } from "../types/event";

interface FormState {
  eventId: string;
  /** The player being edited, or null while adding a new one. */
  playerId: string | null;
  /** Only what the operator changed, so other updates are not overwritten. */
  changes: Record<string, string>;
}

const EMPTY: FormState = { eventId: "", playerId: null, changes: {} };

// What is typed in the player form but not saved yet. The page keeps it, so it
// survives switching tabs and imports that update the players meanwhile.
export function usePlayerForm(event: SavedEvent | null) {
  const [state, setState] = useState<FormState>(EMPTY);
  // Event files written by hand may have no id.
  const eventId = event?.id ?? "";

  // Text for an event or player that is gone does not belong in the form.
  const player: Player | null =
    event?.players.find((candidate) => candidate.id === state.playerId) ?? null;
  const isCurrent =
    state.eventId === eventId && (state.playerId === null || player !== null);
  const { playerId } = isCurrent ? state : EMPTY;
  const editedPlayer = isCurrent ? player : null;
  const savedValue = (fieldId: string) => editedPlayer?.values[fieldId] ?? "";

  // Without fields that were removed meanwhile: nobody can see those.
  const changes = Object.fromEntries(
    Object.entries(isCurrent ? state.changes : {}).filter(
      ([fieldId, value]) =>
        value !== savedValue(fieldId) &&
        event?.fields.some((field) => field.id === fieldId),
    ),
  );
  const isDirty = Object.keys(changes).length > 0;

  useEffect(() => {
    if (!isDirty) return;
    const askFirst = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", askFirst);
    return () => window.removeEventListener("beforeunload", askFirst);
  }, [isDirty]);

  const show = (nextPlayerId: string | null) =>
    setState({ eventId, playerId: nextPlayerId, changes: {} });

  /** Shows a player, or an empty form. False if the operator stays instead. */
  const open = (nextPlayerId: string | null): boolean => {
    if (nextPlayerId === playerId && isDirty) return true;
    if (
      isDirty &&
      !window.confirm(
        editedPlayer
          ? `Your changes to ${editedPlayer.values.handle || "this player"} are not saved yet. Discard them?`
          : "The new player you are typing is not added yet. Discard it?",
      )
    ) {
      return false;
    }
    show(nextPlayerId);
    return true;
  };

  const setValue = (fieldId: string, value: string) =>
    setState((prev) => {
      const isSameForm = prev.eventId === eventId && prev.playerId === playerId;
      const next = { ...(isSameForm ? prev.changes : {}), [fieldId]: value };
      // Typed back to what is saved: later updates of this field count again.
      if (value === savedValue(fieldId)) delete next[fieldId];
      return { eventId, playerId, changes: next };
    });

  return {
    editedPlayer,
    changes,
    setValue,
    open,
    /** Empties the form without asking, after saving or cancelling. */
    clear: () => show(null),
  };
}
