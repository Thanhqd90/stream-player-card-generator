import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { FieldDefinition, Player } from "../types/player";
import { CardTemplate } from "../types/template";
import { CardElementContent, getElementBoxStyle } from "./renderCardElement";

export interface TinyText {
  playerId: string;
  /** The handle, with the place in the player list if that is not enough. */
  name: string;
  /** The fields to shorten. */
  fields: { id: string; label: string }[];
}

// 10px on a 500px wide card. Cards are shown at very different sizes, so what
// is readable depends on the size of the card and not on pixels alone.
const MIN_READABLE_PART_OF_WIDTH = 0.02;
const PLAYERS_PER_STEP = 5;

function describePlayer(player: Player, players: Player[]): string {
  const { handle } = player.values;
  const isUnique =
    !!handle && players.filter((p) => p.values.handle === handle).length === 1;
  if (isUnique) return handle;
  return `${handle || "Player without a handle"} (player ${players.indexOf(player) + 1} in the list)`;
}

const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

// Finds text that had to shrink so much to fit its box that nobody can read it.
// Small text that fits is a choice of the template, so it is not reported.
// Works in steps, so the page keeps responding with a hundred players.
export async function findTinyText(
  players: Player[],
  template: CardTemplate,
  fields: FieldDefinition[],
  signal: AbortSignal,
): Promise<TinyText[]> {
  const elements = template.elements.filter(
    (element) =>
      element.visible !== false &&
      element.fieldId &&
      (element.type === "text" || element.type === "textarea"),
  );
  const minSize = template.width * MIN_READABLE_PART_OF_WIDTH;
  const labels = new Map(fields.map((field) => [field.id, field.label]));
  const found: TinyText[] = [];

  await document.fonts?.ready;

  const container = document.createElement("div");
  container.setAttribute("aria-hidden", "true");
  container.style.cssText =
    "position: fixed; left: -10000px; top: -10000px; visibility: hidden; pointer-events: none;";
  document.body.appendChild(container);
  const root = createRoot(container);

  try {
    for (let i = 0; i < players.length; i += PLAYERS_PER_STEP) {
      await nextTask();
      if (signal.aborted) return [];
      const step = players.slice(i, i + PLAYERS_PER_STEP);
      flushSync(() =>
        root.render(
          step.map((player) => (
            <div key={player.id} data-player>
              {elements.map((element) => (
                <div
                  key={element.id}
                  data-field={element.fieldId}
                  style={getElementBoxStyle(element)}
                >
                  <CardElementContent element={element} player={player} fitText />
                </div>
              ))}
            </div>
          )),
        ),
      );
      container.querySelectorAll("[data-player]").forEach((card, index) => {
        const tiny = Array.from(
          card.querySelectorAll<HTMLElement>("[data-shrunk-to]"),
        )
          .filter((text) => Number(text.dataset.shrunkTo) < minSize)
          .map((text) => text.parentElement!.dataset.field!);
        if (tiny.length === 0) return;
        found.push({
          playerId: step[index].id,
          name: describePlayer(step[index], players),
          fields: [...new Set(tiny)].map((id) => ({
            id,
            label: labels.get(id) ?? id,
          })),
        });
      });
    }
    return found;
  } finally {
    root.unmount();
    container.remove();
  }
}
