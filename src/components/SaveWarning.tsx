import React, { useSyncExternalStore } from "react";
import { SavedEvent } from "../types/event";
import { downloadEventJson } from "../utils/exportEvent";
import { getSaveFailed, subscribeToSaveStatus } from "../utils/storage";
import { themeClasses } from "../utils/themeClasses";

const SaveWarning: React.FC<{ event: SavedEvent }> = ({ event }) => {
  const saveFailed = useSyncExternalStore(
    subscribeToSaveStatus,
    getSaveFailed,
    () => false,
  );

  if (!saveFailed) return null;

  return (
    <div
      role="alert"
      className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-3 text-sm bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border-b border-red-200 dark:border-red-800"
    >
      <span>
        <strong>Your latest changes are not saved.</strong> This browser could
        not store the event, usually because its photos and images take up too
        much space. Export the event before you close or reload this page, then
        import that file to continue later.
      </span>
      <button
        type="button"
        onClick={() => downloadEventJson(event)}
        className={`px-3 py-1 rounded text-sm transition-colors ${themeClasses.button.danger}`}
      >
        Export Event JSON
      </button>
    </div>
  );
};

export default SaveWarning;
