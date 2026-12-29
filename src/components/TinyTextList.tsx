import React, { useEffect, useState } from "react";
import { FieldDefinition, Player } from "../types/player";
import { CardTemplate } from "../types/template";
import { findTinyText, TinyText } from "../utils/findTinyText";

const DELAY_MS = 300;

interface TinyTextListProps {
  players: Player[];
  template: CardTemplate;
  fields: FieldDefinition[];
  onOpenPlayer: (playerId: string, fieldId: string) => void;
}

// Tells the operator which texts to shorten before exporting all cards.
const TinyTextList: React.FC<TinyTextListProps> = ({
  players,
  template,
  fields,
  onOpenPlayer,
}) => {
  const [found, setFound] = useState<TinyText[]>([]);

  useEffect(() => {
    let abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      clearTimeout(timer);
      abort.abort();
      const current = (abort = new AbortController());
      timer = setTimeout(async () => {
        try {
          const result = await findTinyText(
            players,
            template,
            fields,
            current.signal,
          );
          if (!current.signal.aborted) setFound(result);
        } catch (error) {
          // Only a hint: exporting has to stay possible without it.
          console.error("Could not check the text sizes:", error);
        }
      }, DELAY_MS);
    };
    check();
    // Another font has other widths, so what fits can change.
    document.fonts?.addEventListener("loadingdone", check);
    return () => {
      clearTimeout(timer);
      abort.abort();
      document.fonts?.removeEventListener("loadingdone", check);
    };
  }, [players, template, fields]);

  if (found.length === 0) return null;

  return (
    <div
      data-testid="tiny-text-list"
      className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
    >
      <p className="font-medium">
        {found.length === 1
          ? "1 player has text that is too small to read"
          : `${found.length} players have text that is too small to read`}
      </p>
      <p className="mt-1">
        It shrank to fit its box. Click a player to shorten
        the text, or make the box larger in the Template Editor.
      </p>
      <ul className="mt-2 max-h-40 list-disc space-y-1 overflow-y-auto pl-5">
        {found.map(({ playerId, name, fields: tinyFields }) => (
          <li key={playerId} className="break-words">
            <button
              type="button"
              onClick={() => onOpenPlayer(playerId, tinyFields[0].id)}
              className="text-left underline hover:no-underline"
            >
              {name}
            </button>
            : {tinyFields.map((field) => field.label).join(", ")}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default TinyTextList;
