import { expect, test } from "vitest";
import { CardTemplate, TemplateElement } from "../types/template";
import { scaleTemplate } from "./templateSize";

const element = (updates: Partial<TemplateElement>): TemplateElement => ({
  id: "e",
  fieldId: "",
  type: "text",
  x: 50,
  y: 70,
  width: 100,
  height: 40,
  visible: true,
  ...updates,
});
const card = (...elements: TemplateElement[]): CardTemplate => ({
  id: "t",
  name: "",
  width: 500,
  height: 700,
  elements,
});

test("a card twice the size has everything twice the size", () => {
  const { elements, width, height } = scaleTemplate(
    card(element({ fontSize: 14, padding: 8, borderWidth: 1, borderRadius: 6 })),
    1000,
    1400,
  );
  expect([width, height]).toEqual([1000, 1400]);
  expect(elements[0]).toMatchObject({
    x: 100, y: 140, width: 200, height: 80,
    fontSize: 28, padding: 16, borderWidth: 2, borderRadius: 12,
  });
});

test("another shape spreads the boxes, with text sized by the smaller change", () => {
  const { elements } = scaleTemplate(card(element({ fontSize: 10 })), 1500, 1400);
  expect(elements[0]).toMatchObject({
    x: 150, y: 140, width: 300, height: 80, fontSize: 20,
  });
});

test("photos and circles keep their shape, in the middle of their place", () => {
  const { elements } = scaleTemplate(
    card(
      element({ type: "image", width: 100, height: 100 }),
      element({ type: "shape", shapeType: "ellipse", width: 100, height: 100 }),
    ),
    1500,
    1400,
  );
  for (const e of elements)
    expect(e).toMatchObject({ x: 200, y: 140, width: 200, height: 200 });
});

test("an image across the whole card still covers it", () => {
  const { elements } = scaleTemplate(
    card(element({ type: "image", x: 0, y: 0, width: 500, height: 700 })),
    1080,
    1080,
  );
  expect(elements[0]).toMatchObject({ x: 0, y: 0, width: 1080, height: 1080 });
});

test("thin lines and borders never disappear, and absent styles stay absent", () => {
  const { elements } = scaleTemplate(
    card(element({ type: "shape", shapeType: "line", height: 1, borderWidth: 1 })),
    100,
    140,
  );
  expect(elements[0]).toMatchObject({ height: 1, borderWidth: 1 });
  expect(elements[0]).not.toHaveProperty("fontSize");
});
