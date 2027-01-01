import React, { useSyncExternalStore } from "react";
import {
  getLastSavedAt,
  getSaveStatus,
  subscribeToSaveStatus,
} from "../utils/storage";
import { themeClasses } from "../utils/themeClasses";

interface LastSavedProps {
  /** Shown until the first save since the page was opened. */
  updatedAt: string;
}

const LastSaved: React.FC<LastSavedProps> = ({ updatedAt }) => {
  const status = useSyncExternalStore(
    subscribeToSaveStatus,
    getSaveStatus,
    () => "ok" as const,
  );
  const savedAt = useSyncExternalStore(
    subscribeToSaveStatus,
    getLastSavedAt,
    () => null,
  );

  if (status !== "ok") {
    return (
      <span className="text-sm font-medium text-red-600 dark:text-red-400">
        Not saved
      </span>
    );
  }
  return (
    <span className={`text-sm ${themeClasses.muted}`}>
      Last saved: {new Date(savedAt ?? updatedAt).toLocaleString()}
    </span>
  );
};

export default LastSaved;
