import React, { useEffect, useRef, useState } from "react";
import { Player } from "../types/player";
import { CardTemplate } from "../types/template";
import PlayerCard from "./PlayerCard";

// Shows the whole card, scaled down to the available width when it is larger.
const CardPreview: React.FC<{ player: Player; template: CardTemplate }> = ({
  player,
  template,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [availableWidth, setAvailableWidth] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) =>
      setAvailableWidth(entry.contentRect.width),
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const scale = Math.min(1, availableWidth / template.width);

  return (
    <div ref={containerRef} className="w-full min-w-0">
      <div
        data-testid="card-preview"
        className="mx-auto overflow-hidden"
        style={{
          width: template.width * scale,
          height: template.height * scale,
        }}
      >
        <div
          style={{
            width: template.width,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          <PlayerCard player={player} template={template} />
        </div>
      </div>
    </div>
  );
};

export default CardPreview;
