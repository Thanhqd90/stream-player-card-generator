import { FieldDefinition } from "../types/player";
import { CardTemplate, TemplateElement } from "../types/template";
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
}

export interface Design {
  image: string;
  width: number;
  height: number;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const normalizeLabel = (label: string) => label.trim().toLowerCase();

function createFieldId(label: string, fields: FieldDefinition[]): string {
  const base = normalizeLabel(label).replace(/\s+/g, "_");
  let id = base;
  for (let n = 2; fields.some((field) => field.id === id); n++) {
    id = `${base}_${n}`;
  }
  return id;
}

function createElement(
  box: DesignBox,
  field: FieldDefinition,
  zIndex: number,
  cardWidth: number,
): TemplateElement {
  const type = field.type === "number" ? "text" : field.type;
  // Size the text to its box: one line fills a text box, and at least three
  // lines fit in a long text box. Tall boxes stop at a normal reading size.
  const fontSize =
    type === "textarea"
      ? clamp(Math.round(Math.min(box.height / 4.5, cardWidth * 0.038)), 12, 90)
      : clamp(Math.round(box.height * 0.6), 10, 200);

  return {
    id: `${field.id}-design-${box.id}`,
    fieldId: field.id,
    type,
    x: Math.round(box.x),
    y: Math.round(box.y),
    width: Math.round(box.width),
    height: Math.round(box.height),
    visible: true,
    zIndex,
    fontSize,
    fontFamily: "Arial",
    fontWeight: type === "text" ? "bold" : "400",
    color: box.color,
    textAlign: "left",
    lineHeight: type === "text" ? box.height / fontSize : 1.3,
    objectFit: "cover",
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
      createElement(box, field, index + 1, design.width),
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
      backgroundImage: design.image,
      elements,
    },
  };
}
