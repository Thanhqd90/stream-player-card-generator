import React, { useSyncExternalStore } from "react";
import { SavedEvent } from "../types/event";
import { downloadEventJson } from "../utils/exportEvent";
import { getSaveStatus, subscribeToSaveStatus } from "../utils/storage";
import { themeClasses } from "../utils/themeClasses";

const SaveWarning: React.FC<{ event: SavedEvent }> = ({ event }) => {
  const status = useSyncExternalStore(
    subscribeToSaveStatus,
    getSaveStatus,
    () => "ok" as const,
  );

  if (status === "ok") return null;

  return (
    <div
      role="alert"
      className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-3 text-sm bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border-b border-red-200 dark:border-red-800"
    >
      <span>
        {status === "load-failed" ? (
          <>
            <strong>Your saved event could not be opened.</strong> What you see
            here may be out of date, and changes are not saved. Reload the page
            to try again. If you have already made changes, export the event
            first.
          </>
        ) : (
          <>
            <strong>Your latest changes are not saved.</strong> This browser
            could not store the event, usually because the disk or the
            browser&apos;s storage is full. Export the event before you close or
            reload this page, then import that file to continue later.
          </>
        )}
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
