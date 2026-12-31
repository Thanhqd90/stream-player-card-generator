import React, { createRef, useState, useRef } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { Player } from "../types/player";
import { CardTemplate } from "../types/template";
import { ExportScale, SavedEvent } from "../types/event";
import { exportCardAsPng, exportCardAsPngDataUrl } from "../utils/exportCard";
import {
  generateZipFileName,
  generatePlayerCardFileName,
  dedupeFileName,
} from "../utils/fileNames";
import PlayerCard from "./PlayerCard";
import TinyTextList from "./TinyTextList";
import { themeClasses } from "../utils/themeClasses";

export interface ZipProgress {
  done: number;
  total: number;
  cancel: () => void;
}

export const describeZipProgress = ({ done, total }: ZipProgress) =>
  done < total
    ? `Exporting ${done + 1} of ${total}...`
    : "Creating the ZIP file...";

interface ExportButtonsProps {
  selectedPlayer: Player | null;
  players: Player[];
  template: CardTemplate;
  event: SavedEvent;
  onExportScaleChange: (scale: ExportScale) => void;
  onOpenPlayer: (playerId: string, fieldId: string) => void;
  // Kept by the page: this panel unmounts when the user switches tabs, but the
  // export keeps running and must not be started twice.
  zipProgress: ZipProgress | null;
  onZipProgress: (progress: ZipProgress | null) => void;
}

const ExportButtons: React.FC<ExportButtonsProps> = ({
  selectedPlayer,
  players,
  template,
  event,
  onExportScaleChange,
  onOpenPlayer,
  zipProgress,
  onZipProgress,
}) => {
  const [isExportingSingle, setIsExportingSingle] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const scale = event.exportScale ?? 2;

  const handleExportSingleCard = async () => {
    if (!selectedPlayer || !cardRef.current) {
      alert("Please select a player first");
      return;
    }

    setIsExportingSingle(true);
    try {
      await exportCardAsPng(cardRef.current, selectedPlayer, template, scale);
    } catch (error) {
      alert(
        `Export failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    } finally {
      setIsExportingSingle(false);
    }
  };

  const handlePreviewCard = async () => {
    if (!selectedPlayer || !cardRef.current) {
      alert("Please select a player first");
      return;
    }

    setIsPreviewing(true);
    try {
      const dataUrl = await exportCardAsPngDataUrl(
        cardRef.current,
        template,
        scale,
      );
      // Open the data URL in a new tab
      const newTab = window.open();
      if (newTab) {
        newTab.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Player Card Preview</title>
              <style>
                body {
                  margin: 0;
                  padding: 20px;
                  background: #f3f4f6;
                  display: flex;
                  justify-content: center;
                  align-items: center;
                  min-height: 100vh;
                  font-family: system-ui, -apple-system, sans-serif;
                }
                .container {
                  text-align: center;
                }
                img {
                  max-width: 100%;
                  height: auto;
                  border-radius: 8px;
                  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
                }
                .title {
                  margin-bottom: 20px;
                  color: #374151;
                  font-size: 24px;
                  font-weight: 600;
                }
                .close-hint {
                  margin-top: 20px;
                  color: #6b7280;
                  font-size: 14px;
                }
              </style>
            </head>
            <body>
              <div class="container">
                <h1 class="title">Player Card Preview</h1>
                <img />
                <p class="close-hint">Close this tab when done viewing</p>
              </div>
            </body>
          </html>
        `);
        newTab.document.close();
        // A handle can contain anything, so it must not be part of the HTML.
        const handle = selectedPlayer.values.handle || "Player";
        newTab.document.title = `Player Card Preview - ${handle}`;
        const image = newTab.document.querySelector("img")!;
        image.alt = `Player Card for ${handle}`;
        image.src = dataUrl;
      } else {
        alert("Failed to open preview tab. Please allow popups for this site.");
      }
    } catch (error) {
      alert(
        `Preview failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleExportAllCards = async () => {
    if (players.length === 0) {
      alert("No players to export");
      return;
    }

    const total = players.length;
    const abort = new AbortController();
    const cancel = () => abort.abort();
    onZipProgress({ done: 0, total, cancel });

    // Render each card off screen with the same component as the preview, so
    // both always look alike. Its own root keeps the export going if the user
    // switches tabs. The offset is on the container because html-to-image
    // renders blank when the captured element itself is positioned off screen.
    const container = document.createElement("div");
    container.className = themeClasses.panel;
    container.style.cssText =
      "position: fixed; left: -10000px; top: -10000px; pointer-events: none;";
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      const zip = new JSZip();
      const usedFileNames = new Set<string>();
      const failedHandles: string[] = [];

      for (const [index, player] of players.entries()) {
        if (abort.signal.aborted) return;
        const handle = player.values.handle || "player";
        try {
          const card = createRef<HTMLDivElement>();
          flushSync(() =>
            root.render(
              <PlayerCard
                key={player.id}
                ref={card}
                player={player}
                template={template}
              />,
            ),
          );
          if (!card.current) throw new Error("Card did not render");

          const dataUrl = await exportCardAsPngDataUrl(
            card.current,
            template,
            scale,
          );
          const fileName = dedupeFileName(
            generatePlayerCardFileName(handle),
            usedFileNames,
          );
          zip.file(fileName, dataUrl.split(",")[1], { base64: true });
        } catch (error) {
          failedHandles.push(handle);
          console.error(`Failed to export card for ${handle}:`, error);
        }
        onZipProgress({ done: index + 1, total, cancel });
      }

      const exportedCount = players.length - failedHandles.length;
      if (exportedCount > 0) {
        const zipBlob = await zip.generateAsync({ type: "blob" });
        if (abort.signal.aborted) return;
        saveAs(zipBlob, generateZipFileName(event));
      }
      if (failedHandles.length > 0) {
        alert(
          `${exportedCount} of ${players.length} cards were exported. These cards are missing: ${failedHandles.join(", ")}.\n\nCheck the photo of each of these players, then export again.`,
        );
      }
    } catch (error) {
      alert(
        `Export failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    } finally {
      root.unmount();
      container.remove();
      onZipProgress(null);
    }
  };

  return (
    <div className={`${themeClasses.panel} rounded-lg shadow-md p-6`}>
      <h3 className="text-lg font-semibold mb-4 text-slate-950 dark:text-slate-100">
        Export Cards
      </h3>

      <div className="space-y-4">
        {/* Hidden card for single export */}
        {selectedPlayer && (
          <div
            style={{
              position: "fixed",
              left: "-10000px",
              top: "-10000px",
              pointerEvents: "none",
            }}
          >
            <PlayerCard
              ref={cardRef}
              player={selectedPlayer}
              template={template}
            />
          </div>
        )}

        <TinyTextList
          players={players}
          template={template}
          fields={event.fields}
          onOpenPlayer={onOpenPlayer}
        />

        {/* PNG size, used by all three exports below */}
        <div>
          <label
            htmlFor="export-scale"
            className={`block text-sm font-medium mb-1 ${themeClasses.label}`}
          >
            PNG size
          </label>
          <select
            id="export-scale"
            value={scale}
            onChange={(e) =>
              onExportScaleChange(Number(e.target.value) as ExportScale)
            }
            disabled={zipProgress !== null}
            className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 ${themeClasses.input}`}
          >
            <option value={1}>
              {`${template.width} × ${template.height} (same as the design)`}
            </option>
            <option value={2}>
              {`${template.width * 2} × ${template.height * 2} (twice the design, sharper)`}
            </option>
          </select>
          <p className={`mt-1 text-sm ${themeClasses.muted}`}>
            The smaller size exports faster and makes smaller files
          </p>
        </div>

        {/* Export Single Card */}
        <div>
          <button
            onClick={handleExportSingleCard}
            disabled={!selectedPlayer || isExportingSingle}
            className={`w-full px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${themeClasses.button.primary}`}
          >
            {isExportingSingle ? "Exporting..." : "Export Current Card as PNG"}
          </button>
          <p className={`mt-1 text-sm ${themeClasses.muted}`}>
            {selectedPlayer
              ? `Export ${selectedPlayer.values.handle || "player"}'s card as PNG`
              : "Select a player first"}
          </p>
        </div>

        {/* Preview Card */}
        <div>
          <button
            onClick={handlePreviewCard}
            disabled={!selectedPlayer || isPreviewing}
            className={`w-full px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${themeClasses.button.primary.replace("bg-blue-600", "bg-green-600").replace("hover:bg-blue-700", "hover:bg-green-700").replace("focus:ring-blue-500", "focus:ring-green-500")}`}
          >
            {isPreviewing ? "Generating Preview..." : "Preview PNG in New Tab"}
          </button>
          <p className={`mt-1 text-sm ${themeClasses.muted}`}>
            {selectedPlayer
              ? `Preview ${selectedPlayer.values.handle || "player"}'s card in a new tab`
              : "Select a player first"}
          </p>
        </div>

        {/* Export All Cards */}
        <div>
          <button
            onClick={handleExportAllCards}
            disabled={players.length === 0 || zipProgress !== null}
            className={`w-full px-4 py-2 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${themeClasses.button.primary.replace("bg-blue-600", "bg-purple-600").replace("hover:bg-blue-700", "hover:bg-purple-700").replace("focus:ring-blue-500", "focus:ring-purple-500")}`}
          >
            {zipProgress
              ? describeZipProgress(zipProgress)
              : "Export All Cards as ZIP"}
          </button>
          {zipProgress && (
            <button
              type="button"
              onClick={zipProgress.cancel}
              className={`mt-2 w-full rounded-md px-4 py-2 ${themeClasses.button.secondary}`}
            >
              Cancel export
            </button>
          )}
          <p className={`mt-1 text-sm ${themeClasses.muted}`}>
            {zipProgress
              ? "Keep this page open until the download starts. Changes you make now are not in this ZIP."
              : `Export all ${players.length} player card${players.length === 1 ? "" : "s"} as a ZIP file`}
          </p>
        </div>
      </div>
    </div>
  );
};

export default ExportButtons;
