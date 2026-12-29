import React, { useEffect, useRef, useState } from "react";
import { FieldDefinition } from "../types/player";
import { ImportedFont } from "../types/event";
import { CardTemplate } from "../types/template";
import { createDefaultEvent } from "../utils/defaultEvent";
import {
  Area,
  findBackgroundColor,
  getCoverArea,
  readableOn,
} from "../utils/designCover";
import {
  applyDesign,
  createDesignElement,
  Design,
  DesignBox,
  isBoldByDefault,
  MAX_FONT_SIZE,
  MAX_LINE_SPACING,
  MIN_FONT_SIZE,
  MIN_LINE_SPACING,
} from "../utils/designTemplate";
import { BUILTIN_FONTS } from "../utils/fonts";
import { CardElementContent, getElementBoxStyle } from "../utils/renderCardElement";
import { MAX_CARD_SIDE } from "../utils/templateSize";
import { themeClasses } from "../utils/themeClasses";

const MIN_BOX_SIZE = 20;
const NO_FIELD = "no-field";
const SAMPLE_PHOTO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#94a3b8"/><circle cx="50" cy="38" r="17" fill="#e2e8f0"/><path d="M15 100a35 35 0 0 1 70 0z" fill="#e2e8f0"/></svg>',
)}`;

interface DrawnBox extends Omit<DesignBox, "color"> {
  /** Only hides part of the design, without putting a field there. */
  isCoverOnly: boolean;
  isCovered: boolean;
  coverColor: string;
  /** The design's own color inside the box, for when it is not covered. */
  innerColor: string;
  /** Set once the operator picks a color, so it is no longer chosen for them. */
  hasOwnColor: boolean;
}

interface DesignSetupProps {
  fields: FieldDefinition[];
  template: CardTemplate;
  fonts: ImportedFont[];
  onApply: (result: {
    fields: FieldDefinition[];
    template: CardTemplate;
  }) => void;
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

const hasOwnTemplate = (template: CardTemplate) =>
  !!template.backgroundImage ||
  JSON.stringify(template.elements) !==
    JSON.stringify(createDefaultEvent().template.elements);

// Keeps what is being typed until the field is left, so it can be emptied and
// retyped. Leaving it empty goes back to the automatic value.
const AutoNumberInput: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number | undefined) => void;
}> = ({ label, value, min, max, step, onChange }) => {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      type="number"
      aria-label={label}
      title="Empty this for the automatic value"
      min={min}
      max={max}
      step={step}
      value={typed ?? value}
      onChange={(e) => {
        setTyped(e.target.value);
        onChange(Number(e.target.value) || undefined);
      }}
      onBlur={() => setTyped(null)}
      className={`w-16 rounded px-2 py-1 ${themeClasses.input}`}
    />
  );
};

const DesignSetup: React.FC<DesignSetupProps> = ({
  fields,
  template,
  fonts,
  onApply,
}) => {
  const [design, setDesign] = useState<Design | null>(null);
  const [boxes, setBoxes] = useState<DrawnBox[]>([]);
  const [drawing, setDrawing] = useState<Area | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [shownWidth, setShownWidth] = useState(0);
  // Most designs use one font, so new boxes start with the last one chosen.
  const [lastFont, setLastFont] = useState<
    Pick<DrawnBox, "fontFamily" | "isItalic">
  >({});
  const canvasRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const pixelsRef = useRef<CanvasRenderingContext2D | null>(null);

  // While the dialog is open, Ctrl+Z takes back the last box. Without this, the
  // app-wide undo would silently revert work behind the dialog.
  const isOpen = design !== null;

  // The samples are drawn at card size and scaled to the design as shown.
  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setShownWidth(entry.contentRect.width),
    );
    observer.observe(canvasRef.current);
    return () => observer.disconnect();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || (key !== "z" && key !== "y")) return;
      e.stopPropagation();
      const target = e.target as HTMLElement;
      if (
        target instanceof HTMLInputElement &&
        ["text", "number"].includes(target.type)
      ) {
        return;
      }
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
    const color = findBackgroundColor(pixelsRef.current!, area, false);
    setBoxes([
      ...boxes,
      {
        ...area,
        id: crypto.randomUUID(),
        fieldId: isFirst && fields.some((f) => f.id === "handle") ? "handle" : "",
        name: "",
        type: "text",
        isCoverOnly: false,
        isCovered: color !== null,
        coverColor: color ?? "#ffffff",
        innerColor: color ?? "#ffffff",
        hasOwnColor: false,
        ...lastFont,
      },
    ]);
  };

  const fieldOf = (box: DrawnBox) =>
    fields.find((field) => field.id === box.fieldId);
  const typeOf = (box: DrawnBox) => fieldOf(box)?.type ?? box.type;
  const isPhoto = (box: DrawnBox) => !box.isCoverOnly && typeOf(box) === "image";
  const textColor = (box: DrawnBox) =>
    readableOn(box.isCovered ? box.coverColor : box.innerColor);

  const fontNames = Array.from(
    new Set([...BUILTIN_FONTS, ...fonts.map((font) => font.name)]),
  );

  const elementOf = (box: DrawnBox, label: string) =>
    createDesignElement(
      { ...box, color: textColor(box) },
      { id: box.id, label, type: typeOf(box) },
      0,
      design!,
    );

  const applyFontToAll = ({ fontFamily, isItalic }: DrawnBox) => {
    setLastFont({ fontFamily, isItalic });
    setBoxes(boxes.map((box) => ({ ...box, fontFamily, isItalic })));
  };

  const cancelDrawing = () => {
    startRef.current = null;
    setDrawing(null);
  };

  const updateBox = (id: string, updates: Partial<DrawnBox>) => {
    if ("fontFamily" in updates || "isItalic" in updates) {
      const box = boxes.find((candidate) => candidate.id === id);
      setLastFont({
        fontFamily: box?.fontFamily,
        isItalic: box?.isItalic,
        ...updates,
      });
    }
    setBoxes(
      boxes.map((box) => {
        if (box.id !== id) return box;
        const next = { ...box, ...updates };
        // Photos take their cover color from outside the box, text from inside.
        if (isPhoto(next) !== isPhoto(box) && !next.hasOwnColor) {
          next.coverColor =
            findBackgroundColor(pixelsRef.current!, next, isPhoto(next)) ??
            next.coverColor;
        }
        return next;
      }),
    );
  };

  // The design with everything under the covered boxes painted over.
  const createCoveredDesign = (source: Design): Design => {
    const covered = boxes.filter((box) => box.isCovered || box.isCoverOnly);
    if (covered.length === 0) return source;

    const { canvas, context } = drawToCanvas(
      pixelsRef.current!.canvas,
      source.width,
      source.height,
    );
    covered.forEach((box) => {
      const area = getCoverArea(box, isPhoto(box), source);
      context.fillStyle = box.coverColor;
      context.fillRect(area.x, area.y, area.width, area.height);
    });
    return { ...source, image: canvas.toDataURL("image/png") };
  };

  const close = () => {
    setDesign(null);
    setBoxes([]);
    setLastFont({});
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
    const fieldBoxes = boxes
      .filter((box) => !box.isCoverOnly)
      .map((box) => ({ ...box, color: textColor(box) }));
    onApply(
      applyDesign(fields, template, createCoveredDesign(design), fieldBoxes),
    );
    setMessage(
      `Template created: ${design.width} × ${design.height}px with ${fieldBoxes.length} ${fieldBoxes.length === 1 ? "element" : "elements"}. Fine-tune sizes and positions in the Template Editor.`,
    );
    close();
  };

  const isUnnamed = (box: DrawnBox) =>
    !box.isCoverOnly && !box.fieldId && !box.name.trim();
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
        goes. The card takes the size of the image. Sample
        text and photos in the design can be covered.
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
                {boxes
                  .filter((box) => box.isCovered || box.isCoverOnly)
                  .map((box) => (
                    <div
                      key={box.id}
                      className="pointer-events-none absolute"
                      style={{
                        ...percentStyle(getCoverArea(box, isPhoto(box), design)),
                        backgroundColor: box.coverColor,
                      }}
                    />
                  ))}
                {/* What each box will look like, drawn like the real card */}
                <div
                  className="pointer-events-none absolute left-0 top-0 origin-top-left"
                  style={{
                    width: design.width,
                    height: design.height,
                    transform: `scale(${shownWidth / design.width})`,
                  }}
                >
                  {boxes
                    .filter((box) => !box.isCoverOnly)
                    .map((box) => {
                      const label =
                        fieldOf(box)?.label ?? (box.name.trim() || "New field");
                      const element = elementOf(box, label);
                      const value = isPhoto(box)
                        ? SAMPLE_PHOTO
                        : typeOf(box) === "textarea"
                          ? `${label}\nSecond line\nThird line`
                          : label;
                      return (
                        <div key={box.id} style={getElementBoxStyle(element)}>
                          <CardElementContent
                            element={element}
                            player={{ id: "sample", values: { [box.id]: value } }}
                          />
                        </div>
                      );
                    })}
                </div>
                {boxes.map((box, index) => (
                  <div
                    key={box.id}
                    className="pointer-events-none absolute border-2 border-blue-500"
                    style={percentStyle(box)}
                  >
                    <span className="absolute bottom-full left-0 bg-blue-600 px-1 text-xs font-bold text-white">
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
                What is under a box is covered with the color around it, which
                stays visible on gradients and textures.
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
                        value={box.isCoverOnly ? NO_FIELD : box.fieldId}
                        onChange={(e) =>
                          updateBox(
                            box.id,
                            e.target.value === NO_FIELD
                              ? { isCoverOnly: true, fieldId: "" }
                              : { isCoverOnly: false, fieldId: e.target.value },
                          )
                        }
                        className={`min-w-0 flex-1 rounded px-2 py-1 text-sm ${themeClasses.input}`}
                      >
                        <option value="">New field</option>
                        <option value={NO_FIELD}>No field, only cover</option>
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
                    {!box.fieldId && !box.isCoverOnly && (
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
                    {!box.isCoverOnly && !isPhoto(box) && (
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <select
                          aria-label={`Font of box ${index + 1}`}
                          value={box.fontFamily ?? "Arial"}
                          onChange={(e) =>
                            updateBox(box.id, { fontFamily: e.target.value })
                          }
                          className={`min-w-0 flex-1 rounded px-2 py-1 ${themeClasses.input}`}
                        >
                          {fontNames.map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                        </select>
                        {(
                          [
                            ["Bold", "isBold", "font-bold"],
                            ["Italic", "isItalic", "italic"],
                          ] as const
                        ).map(([name, key, className]) => {
                          const isOn =
                            box[key] ??
                            (key === "isBold" && isBoldByDefault(typeOf(box)));
                          return (
                            <button
                              key={key}
                              type="button"
                              aria-label={`${name} in box ${index + 1}`}
                              aria-pressed={isOn}
                              onClick={() => updateBox(box.id, { [key]: !isOn })}
                              className={`h-7 w-7 rounded ${className} ${isOn ? "bg-blue-600 text-white" : themeClasses.button.secondary}`}
                            >
                              {name[0]}
                            </button>
                          );
                        })}
                        <select
                          aria-label={`Alignment of box ${index + 1}`}
                          value={box.textAlign ?? "left"}
                          onChange={(e) =>
                            updateBox(box.id, {
                              textAlign: e.target.value as DesignBox["textAlign"],
                            })
                          }
                          className={`rounded px-1 py-1 ${themeClasses.input}`}
                        >
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                        <label
                          className={`flex items-center gap-2 ${themeClasses.label}`}
                        >
                          Size (px)
                          <AutoNumberInput
                            label={`Text size of box ${index + 1}`}
                            value={elementOf(box, "").fontSize!}
                            min={MIN_FONT_SIZE}
                            max={MAX_FONT_SIZE}
                            onChange={(fontSize) =>
                              updateBox(box.id, { fontSize })
                            }
                          />
                        </label>
                        {typeOf(box) === "textarea" && (
                          <label
                            className={`flex items-center gap-2 ${themeClasses.label}`}
                          >
                            Line spacing
                            <AutoNumberInput
                              label={`Line spacing of box ${index + 1}`}
                              value={elementOf(box, "").lineHeight!}
                              min={MIN_LINE_SPACING}
                              max={MAX_LINE_SPACING}
                              step={0.1}
                              onChange={(lineSpacing) =>
                                updateBox(box.id, { lineSpacing })
                              }
                            />
                          </label>
                        )}
                        {boxes.some(
                          (other) =>
                            !other.isCoverOnly &&
                            !isPhoto(other) &&
                            ((other.fontFamily ?? "Arial") !==
                              (box.fontFamily ?? "Arial") ||
                              !!other.isItalic !== !!box.isItalic),
                        ) && (
                          <button
                            type="button"
                            onClick={() => applyFontToAll(box)}
                            className="text-blue-600 hover:underline dark:text-blue-400"
                          >
                            Use this font in every box
                          </button>
                        )}
                      </div>
                    )}
                    {isPhoto(box) && (
                      <div className={`space-y-2 text-sm ${themeClasses.label}`}>
                        <label className="flex items-center gap-2">
                          <span className="whitespace-nowrap">Rounded corners</span>
                          <input
                            type="range"
                            aria-label={`Rounded corners of box ${index + 1}`}
                            min={0}
                            max={50}
                            value={box.cornerPercent ?? 0}
                            onChange={(e) =>
                              updateBox(box.id, {
                                cornerPercent: Number(e.target.value),
                              })
                            }
                            className="min-w-0 flex-1"
                          />
                        </label>
                        <label className="flex items-center gap-2">
                          <span className="flex-1">Border (px)</span>
                          <input
                            type="number"
                            aria-label={`Border of box ${index + 1}`}
                            min={0}
                            max={100}
                            value={box.borderWidth ?? 0}
                            onChange={(e) =>
                              updateBox(box.id, {
                                borderWidth: Math.min(
                                  100,
                                  Math.max(0, Number(e.target.value)),
                                ),
                              })
                            }
                            className={`w-16 rounded px-2 py-1 ${themeClasses.input}`}
                          />
                          <input
                            type="color"
                            aria-label={`Border color of box ${index + 1}`}
                            value={box.borderColor ?? "#000000"}
                            onChange={(e) =>
                              updateBox(box.id, { borderColor: e.target.value })
                            }
                            className="h-6 w-10 cursor-pointer"
                          />
                        </label>
                      </div>
                    )}
                    <div
                      className={`flex items-center justify-between gap-2 text-sm ${themeClasses.label}`}
                    >
                      {box.isCoverOnly ? (
                        <span>Cover color</span>
                      ) : (
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            aria-label={`Cover what is under box ${index + 1}`}
                            checked={box.isCovered}
                            onChange={(e) =>
                              updateBox(box.id, { isCovered: e.target.checked })
                            }
                          />
                          Cover what is underneath
                        </label>
                      )}
                      {(box.isCovered || box.isCoverOnly) && (
                        <input
                          type="color"
                          aria-label={`Cover color of box ${index + 1}`}
                          value={box.coverColor}
                          onChange={(e) =>
                            updateBox(box.id, {
                              coverColor: e.target.value,
                              hasOwnColor: true,
                            })
                          }
                          className="h-6 w-10 cursor-pointer"
                        />
                      )}
                    </div>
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
                  disabled={
                    boxes.every((box) => box.isCoverOnly) || unnamedCount > 0
                  }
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
