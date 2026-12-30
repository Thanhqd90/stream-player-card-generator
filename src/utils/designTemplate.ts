import { FieldDefinition } from "../types/player";
import { CardTemplate, TemplateElement } from "../types/template";
import { createFieldId } from "./fieldIds";
import { clampElementToBounds } from "./templateSize";

// An area the operator drew on the design, in card pixels.
export interface DesignBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** An existing field, or "" to create one from `name` and `type`. */
  fieldId: string;
  name: string;
  type: "text" | "textarea" | "image";
  /** Text color that is readable on this part of the design. */
  color: string;
  fontFamily?: string;
  /** Text size in card pixels. Missing means sized from the box. */
  fontSize?: number;
  /** Height of a line of long text, as a multiple of the text size. */
  lineSpacing?: number;
  /** Missing means bold for short text and normal for long text. */
  isBold?: boolean;
  isItalic?: boolean;
  textAlign?: "left" | "center" | "right";
  /** Photo corners, as a percentage of the shorter side. 50 makes a circle. */
  cornerPercent?: number;
  /** Photo border, in card pixels. */
  borderWidth?: number;
  borderColor?: string;
}

export interface Design {
  image: string;
  width: number;
  height: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const normalizeLabel = (label: string) => label.trim().toLowerCase();

export const MIN_FONT_SIZE = 8;
export const MAX_FONT_SIZE = 500;
export const MIN_LINE_SPACING = 0.8;
export const MAX_LINE_SPACING = 3;
const DEFAULT_LINE_SPACING = 1.3;

export const isBoldByDefault = (type: FieldDefinition["type"]) =>
  type !== "textarea";

// Size the text to its box: one line fills a text box, and at least three
// lines fit in a long text box. Tall boxes stop at a normal reading size.
const getAutoFontSize = (
  isLongText: boolean,
  height: number,
  cardWidth: number,
  lineSpacing: number,
) =>
  isLongText
    ? clamp(
        Math.round(Math.min(height / (3.46 * lineSpacing), cardWidth * 0.038)),
        12,
        90,
      )
    : clamp(Math.round(height * 0.6), 10, 200);

export function createDesignElement(
  box: DesignBox,
  field: FieldDefinition,
  zIndex: number,
  card: { width: number; height: number },
): TemplateElement {
  const type = field.type === "number" ? "text" : field.type;
  const lineSpacing = clamp(
    box.lineSpacing ?? DEFAULT_LINE_SPACING,
    MIN_LINE_SPACING,
    MAX_LINE_SPACING,
  );
  const fontSize = box.fontSize
    ? clamp(Math.round(box.fontSize), MIN_FONT_SIZE, MAX_FONT_SIZE)
    : getAutoFontSize(type === "textarea", box.height, card.width, lineSpacing);
  // A box drawn tightly around the letters would cut off larger text, so the
  // element grows evenly above and below to keep the text where it was drawn,
  // unless that would push it over the edge of the card.
  const height =
    type === "text"
      ? Math.min(card.height, Math.max(box.height, fontSize * 1.2))
      : box.height;
  const y = clamp(
    box.y - (height - box.height) / 2,
    0,
    Math.max(0, card.height - height),
  );

  const photoStyle: Partial<TemplateElement> =
    type === "image"
      ? {
          borderRadius: Math.round(
            (Math.min(box.width, box.height) * (box.cornerPercent ?? 0)) / 100,
          ),
          borderWidth: box.borderWidth ?? 0,
          borderColor: box.borderColor ?? "#000000",
        }
      : {};

  return {
    id: `${field.id}-design-${box.id}`,
    fieldId: field.id,
    type,
    x: Math.round(box.x),
    y: Math.round(y),
    width: Math.round(box.width),
    height: Math.round(height),
    visible: true,
    zIndex,
    fontSize,
    fontFamily: box.fontFamily ?? "Arial",
    fontWeight: (box.isBold ?? isBoldByDefault(type)) ? "700" : "400",
    fontStyle: box.isItalic ? "italic" : "normal",
    color: box.color,
    textAlign: box.textAlign ?? "left",
    lineHeight: type === "text" ? height / fontSize : lineSpacing,
    objectFit: "cover",
    ...photoStyle,
  };
}

// Turns a design and the boxes drawn on it into fields and a template. Existing
// fields are kept, so players that were already imported lose nothing.
export function applyDesign(
  fields: FieldDefinition[],
  template: CardTemplate,
  design: Design,
  boxes: DesignBox[],
): { fields: FieldDefinition[]; template: CardTemplate } {
  const nextFields = [...fields];

  const elements = boxes.map((box, index) => {
    let field = nextFields.find((candidate) =>
      box.fieldId
        ? candidate.id === box.fieldId
        : normalizeLabel(candidate.label) === normalizeLabel(box.name),
    );
    if (!field) {
      field = {
        id: createFieldId(box.name, nextFields),
        label: box.name.trim(),
        type: box.type,
      };
      nextFields.push(field);
    }
    return clampElementToBounds(
      createDesignElement(box, field, index + 1, design),
      design.width,
      design.height,
    );
  });

  return {
    fields: nextFields,
    template: {
      ...template,
      width: design.width,
      height: design.height,
      designSize: undefined,
      backgroundImage: design.image,
      elements,
    },
  };
}
