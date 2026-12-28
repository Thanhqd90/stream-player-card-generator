import React, { useEffect, useRef, useState } from "react";
import { FieldDefinition } from "../types/player";
import { CardTemplate } from "../types/template";
import { createDefaultEvent } from "../utils/defaultEvent";
import { applyDesign, Design, DesignBox } from "../utils/designTemplate";
import { themeClasses } from "../utils/themeClasses";

const MAX_CARD_SIDE = 2400;
const MIN_BOX_SIZE = 20;

interface DesignSetupProps {
  fields: FieldDefinition[];
  template: CardTemplate;
  onApply: (result: {
    fields: FieldDefinition[];
    template: CardTemplate;
  }) => void;
}

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("The file could not be read"));
    reader.readAsDataURL(file);
  });

function drawToCanvas(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This browser could not process the image");
  context.drawImage(source, 0, 0, width, height);
  return { canvas, context };
}

// Black or white, whichever is readable on this part of the design.
function readableColor(context: CanvasRenderingContext2D, area: Area): string {
  const { data } = context.getImageData(
    Math.round(area.x),
    Math.round(area.y),
    Math.max(1, Math.round(area.width)),
    Math.max(1, Math.round(area.height)),
  );
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    total += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
  }
  return total / (data.length / 4) > 140 ? "#000000" : "#ffffff";
}

const hasOwnTemplate = (template: CardTemplate) =>
  !!template.backgroundImage ||
  JSON.stringify(template.elements) !==
    JSON.stringify(createDefaultEvent().template.elements);

const DesignSetup: React.FC<DesignSetupProps> = ({
  fields,
  template,
  onApply,
}) => {
  const [design, setDesign] = useState<Design | null>(null);
  const [boxes, setBoxes] = useState<DesignBox[]>([]);
  const [drawing, setDrawing] = useState<Area | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const pixelsRef = useRef<CanvasRenderingContext2D | null>(null);

  // While the dialog is open, Ctrl+Z takes back the last box. Without this, the
  // app-wide undo would silently revert work behind the dialog.
  const isOpen = design !== null;
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || (key !== "z" && key !== "y")) return;
      e.stopPropagation();
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      e.preventDefault();
      if (key === "z" && !e.shiftKey) setBoxes((prev) => prev.slice(0, -1));
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setMessage(null);
    try {
      const source = await readFile(file);
      const img = new Image();
      img.src = source;
      await img.decode();
      const { naturalWidth, naturalHeight } = img;
      const scale = Math.min(
        1,
        MAX_CARD_SIDE / Math.max(naturalWidth, naturalHeight),
      );
      const width = Math.round(naturalWidth * scale);
      const height = Math.round(naturalHeight * scale);
      if (Math.min(width, height) < 50) {
        throw new Error(
          `The image is only ${naturalWidth} × ${naturalHeight}px, which is too small for a card`,
        );
      }
      const { canvas, context } = drawToCanvas(img, width, height);
      pixelsRef.current = context;
      setBoxes([]);
      setDesign({
        // Keep the original file unless it has to shrink, so it stays sharp.
        image: scale < 1 ? canvas.toDataURL("image/png") : source,
        width,
        height,
      });
    } catch (error) {
      setMessage(
        `This design could not be opened. ${error instanceof Error ? error.message : ""}. Try exporting it again as a PNG.`,
      );
    } finally {
      setIsLoading(false);
      input.value = "";
    }
  };

  // Pointer position in card pixels, whatever size the design is shown at.
  const toCardPoint = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const limit = (value: number, max: number) =>
      Math.min(max, Math.max(0, value));
    return {
      x: limit(((e.clientX - rect.left) / rect.width) * design!.width, design!.width),
      y: limit(((e.clientY - rect.top) / rect.height) * design!.height, design!.height),
    };
  };

  const areaTo = (point: { x: number; y: number }): Area => {
    const start = startRef.current!;
    return {
      x: Math.min(start.x, point.x),
      y: Math.min(start.y, point.y),
      width: Math.abs(point.x - start.x),
      height: Math.abs(point.y - start.y),
    };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startRef.current = toCardPoint(e);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (startRef.current) setDrawing(areaTo(toCardPoint(e)));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!startRef.current) return;
    const area = areaTo(toCardPoint(e));
    startRef.current = null;
    setDrawing(null);
    if (area.width < MIN_BOX_SIZE || area.height < MIN_BOX_SIZE) return;

    // The first box is usually the player's name.
    const isFirst = boxes.length === 0;
    setBoxes([
      ...boxes,
      {
        ...area,
        id: crypto.randomUUID(),
        fieldId: isFirst && fields.some((f) => f.id === "handle") ? "handle" : "",
        name: "",
        type: "text",
        color: readableColor(pixelsRef.current!, area),
      },
    ]);
  };

  const cancelDrawing = () => {
    startRef.current = null;
    setDrawing(null);
  };

  const updateBox = (id: string, updates: Partial<DesignBox>) =>
    setBoxes(boxes.map((box) => (box.id === id ? { ...box, ...updates } : box)));

  const close = () => {
    setDesign(null);
    setBoxes([]);
    pixelsRef.current = null;
  };

  const handleCancel = () => {
    if (
      boxes.length === 0 ||
      window.confirm(`Discard this design and the ${boxes.length} boxes you drew?`)
    ) {
      close();
    }
  };

  const handleApply = () => {
    if (!design) return;
    if (
      hasOwnTemplate(template) &&
      !window.confirm(
        "This replaces the background and all elements of your current template. Your players and fields are kept. You can undo this with Ctrl+Z.",
      )
    ) {
      return;
    }
    onApply(applyDesign(fields, template, design, boxes));
    setMessage(
      `Template created: ${design.width} × ${design.height}px with ${boxes.length} ${boxes.length === 1 ? "element" : "elements"}. Fine-tune fonts and positions in the Template Editor.`,
    );
    close();
  };

  const isUnnamed = (box: DesignBox) => !box.fieldId && !box.name.trim();
  const unnamedCount = boxes.filter(isUnnamed).length;

  const percentStyle = (area: Area): React.CSSProperties => ({
    left: `${(area.x / design!.width) * 100}%`,
    top: `${(area.y / design!.height) * 100}%`,
    width: `${(area.width / design!.width) * 100}%`,
    height: `${(area.height / design!.height) * 100}%`,
  });

  return (
    <div className={`${themeClasses.panel} rounded-lg shadow-md p-6`}>
      <h3 className="text-lg font-semibold mb-2 text-slate-950 dark:text-slate-100">
        Start from your design
      </h3>
      <p className={`mb-3 text-sm ${themeClasses.muted}`}>
        Upload the card design, then draw a box where each piece of information
        goes. The card takes the size of the image. A design without sample text
        works best.
      </p>
      <label
        htmlFor="design-file"
        className={`block text-sm font-medium mb-2 ${themeClasses.label}`}
      >
        Design image (PNG, JPG or WebP)
      </label>
      <input
        type="file"
        id="design-file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFile}
        disabled={isLoading}
        className={`block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 dark:file:bg-blue-900/20 file:text-blue-700 dark:file:text-blue-300 disabled:opacity-50 ${themeClasses.input}`}
      />
      {(isLoading || message) && (
        <p role="status" className={`mt-3 text-sm ${themeClasses.label}`}>
          {isLoading ? "Opening the design..." : message}
        </p>
      )}

      {design && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Draw the fields on your design"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div
            className={`${themeClasses.panel} flex max-h-full w-full max-w-6xl flex-col gap-4 overflow-y-auto rounded-lg p-4 shadow-xl lg:flex-row`}
          >
            <div className="flex flex-1 items-start justify-center">
              <div
                ref={canvasRef}
                data-testid="design-canvas"
                className="relative cursor-crosshair touch-none select-none"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={cancelDrawing}
              >
                <img
                  src={design.image}
                  alt="Your card design"
                  draggable={false}
                  className="block"
                  style={{ maxWidth: "100%", maxHeight: "82vh" }}
                />
                {boxes.map((box, index) => (
                  <div
                    key={box.id}
                    className="pointer-events-none absolute border-2 border-blue-500 bg-blue-500/25"
                    style={percentStyle(box)}
                  >
                    <span className="absolute left-0 top-0 bg-blue-600 px-1 text-xs font-bold text-white">
                      {index + 1}
                    </span>
                  </div>
                ))}
                {drawing && (
                  <div
                    className="pointer-events-none absolute border-2 border-dashed border-blue-500 bg-blue-500/10"
                    style={percentStyle(drawing)}
                  />
                )}
              </div>
            </div>

            <div className="flex w-full flex-col gap-3 lg:w-80">
              <h4 className={`font-semibold ${themeClasses.label}`}>
                Draw a box for each field
              </h4>
              <p className={`text-sm ${themeClasses.muted}`}>
                {design.width} × {design.height}px. Drag on the design to draw a
                box, then say what goes in it. Ctrl+Z removes the last box.
              </p>

              <ul className="space-y-3 overflow-y-auto lg:max-h-[55vh]">
                {boxes.map((box, index) => (
                  <li
                    key={box.id}
                    className="space-y-2 rounded border border-slate-200 p-3 dark:border-slate-700"
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-blue-600 px-2 text-sm font-bold text-white">
                        {index + 1}
                      </span>
                      <select
                        aria-label={`Field for box ${index + 1}`}
                        value={box.fieldId}
                        onChange={(e) =>
                          updateBox(box.id, { fieldId: e.target.value })
                        }
                        className={`min-w-0 flex-1 rounded px-2 py-1 text-sm ${themeClasses.input}`}
                      >
                        <option value="">New field</option>
                        {fields.map((field) => (
                          <option key={field.id} value={field.id}>
                            {field.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label={`Delete box ${index + 1}`}
                        onClick={() =>
                          setBoxes(boxes.filter((b) => b.id !== box.id))
                        }
                        className="px-1 text-sm text-red-600 hover:underline dark:text-red-400"
                      >
                        Delete
                      </button>
                    </div>
                    {!box.fieldId && (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          aria-label={`Name of box ${index + 1}`}
                          placeholder="Name, e.g. Team"
                          value={box.name}
                          onChange={(e) =>
                            updateBox(box.id, { name: e.target.value })
                          }
                          className={`min-w-0 flex-1 rounded px-2 py-1 text-sm ${themeClasses.input}`}
                        />
                        <select
                          aria-label={`Type of box ${index + 1}`}
                          value={box.type}
                          onChange={(e) =>
                            updateBox(box.id, {
                              type: e.target.value as DesignBox["type"],
                            })
                          }
                          className={`rounded px-2 py-1 text-sm ${themeClasses.input}`}
                        >
                          <option value="text">Text</option>
                          <option value="textarea">Long text</option>
                          <option value="image">Photo</option>
                        </select>
                      </div>
                    )}
                  </li>
                ))}
              </ul>

              {unnamedCount > 0 && (
                <p className={`text-sm ${themeClasses.muted}`}>
                  Name every box to continue.
                </p>
              )}
              <div className="mt-auto flex justify-end gap-3">
                <button
                  type="button"
                  onClick={handleCancel}
                  className={`rounded px-4 py-2 ${themeClasses.button.secondary}`}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApply}
                  disabled={boxes.length === 0 || unnamedCount > 0}
                  className={`rounded px-4 py-2 disabled:cursor-not-allowed disabled:opacity-50 ${themeClasses.button.primary}`}
                >
                  Create template
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DesignSetup;
