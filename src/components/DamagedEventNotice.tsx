import React, { useState, useSyncExternalStore } from "react";
import { saveAs } from "file-saver";
import {
  deleteDamagedCopy,
  getDamagedCopyKey,
  readDamagedCopy,
  subscribeToSaveStatus,
} from "../utils/storage";
import { themeClasses } from "../utils/themeClasses";

const DamagedEventNotice: React.FC = () => {
  const copyKey = useSyncExternalStore(
    subscribeToSaveStatus,
    getDamagedCopyKey,
    () => null,
  );
  const [error, setError] = useState<string | null>(null);

  if (!copyKey) return null;

  const download = async () => {
    try {
      setError(null);
      const copy = JSON.stringify(await readDamagedCopy(), null, 2);
      saveAs(
        new Blob([copy], { type: "application/json" }),
        "damaged-event.json",
      );
    } catch {
      setError("The copy could not be read. Reload the page to try again.");
    }
  };

  const remove = async () => {
    if (
      !window.confirm(
        "Delete the copy of the damaged event? This cannot be undone.",
      )
    ) {
      return;
    }
    try {
      setError(null);
      await deleteDamagedCopy();
    } catch {
      setError("The copy could not be deleted.");
    }
  };

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-3 text-sm bg-amber-50 dark:bg-amber-950 text-amber-900 dark:text-amber-200 border-b border-amber-200 dark:border-amber-800"
    >
      <span>
        <strong>A saved event was damaged and could not be opened.</strong> A
        copy was kept. Download it to keep the player data. If you have an
        exported event file, import it on the Setup tab to continue from there.
        {error && <> {error}</>}
      </span>
      <span className="flex gap-2">
        <button
          type="button"
          onClick={download}
          className={`px-3 py-1 rounded ${themeClasses.button.primary}`}
        >
          Download the copy
        </button>
        <button
          type="button"
          onClick={remove}
          className={`px-3 py-1 rounded ${themeClasses.button.secondary}`}
        >
          Delete the copy
        </button>
      </span>
    </div>
  );
};

export default DamagedEventNotice;
