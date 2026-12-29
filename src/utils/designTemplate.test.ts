import { expect, test } from "vitest";
import { createDefaultEvent } from "./defaultEvent";
import { applyDesign, createDesignElement, DesignBox } from "./designTemplate";

const { fields, template } = createDefaultEvent();
const design = { image: "data:image/png;base64,x", width: 1000, height: 1400 };
const box = (values: Partial<DesignBox>): DesignBox => ({
  id: "1",
  x: 100,
  y: 200,
  width: 400,
  height: 100,
  fieldId: "",
  name: "",
  type: "text",
  color: "#ffffff",
  ...values,
});

test("the card takes the size and image of the design", () => {
  const result = applyDesign(fields, template, design, [
    box({ fieldId: "handle" }),
  ]);
  expect(result.template).toMatchObject({
    width: 1000,
    height: 1400,
    backgroundImage: design.image,
  });
  expect(result.template.elements).toHaveLength(1);
  expect(result.template.elements[0]).toMatchObject({
    fieldId: "handle",
    x: 100,
    y: 200,
    width: 400,
    height: 100,
  });
});

test("a named box becomes a new field and existing fields are kept", () => {
  const result = applyDesign(fields, template, design, [
    box({ name: " Team Name ", type: "textarea" }),
  ]);
  expect(result.fields).toEqual([
    ...fields,
    { id: "team_name", label: "Team Name", type: "textarea" },
  ]);
  expect(result.template.elements[0].fieldId).toBe("team_name");
});

test("a name that matches an existing field reuses it", () => {
  const result = applyDesign(fields, template, design, [
    box({ name: "fun fact" }),
    box({ id: "2", name: "FUN FACT" }),
  ]);
  expect(result.fields).toEqual(fields);
  expect(result.template.elements.map((el) => el.fieldId)).toEqual([
    "funFact",
    "funFact",
  ]);
  expect(result.template.elements[0].type).toBe("textarea");
});

test("a new field never takes the id of another field", () => {
  const existing = [{ id: "team", label: "Club", type: "text" as const }];
  const result = applyDesign(existing, template, design, [
    box({ name: "Team" }),
  ]);
  expect(result.fields.map((field) => field.id)).toEqual(["team", "team_2"]);
});

test("the style chosen for a box is used, with sensible defaults", () => {
  const [plain, styled, photo, long] = applyDesign(fields, template, design, [
    box({ fieldId: "handle" }),
    box({
      fieldId: "location",
      fontFamily: "Georgia",
      isBold: false,
      isItalic: true,
      textAlign: "center",
    }),
    box({ fieldId: "playerPhoto", height: 300, cornerPercent: 10, borderWidth: 4 }),
    box({ fieldId: "funFact" }),
  ]).template.elements;
  expect(plain).toMatchObject({ fontFamily: "Arial", fontWeight: "700", textAlign: "left" });
  expect(styled).toMatchObject({
    fontFamily: "Georgia",
    fontWeight: "400",
    fontStyle: "italic",
    textAlign: "center",
  });
  expect(photo).toMatchObject({ borderRadius: 30, borderWidth: 4 });
  expect(long.fontWeight).toBe("400");
});

test("long text fits three lines, and stays readable in a tall box", () => {
  const sizeFor = (height: number) => {
    const { elements } = applyDesign(
      fields,
      template,
      { ...design, width: 1080, height: 2048 },
      [box({ fieldId: "funFact", width: 750, height })],
    ).template;
    return elements[0].fontSize! * elements[0].lineHeight!;
  };
  expect(sizeFor(175) * 3).toBeLessThanOrEqual(175);
  expect(sizeFor(175)).toBeGreaterThan(45);
  expect(sizeFor(900)).toBeLessThan(60);
});

test("text larger than its box grows around the middle, long text does not", () => {
  const [large, small, long] = applyDesign(fields, template, design, [
    box({ fieldId: "handle", fontSize: 150 }),
    box({ fieldId: "location", fontSize: 20 }),
    box({ fieldId: "funFact", fontSize: 40 }),
  ]).template.elements;
  expect(large).toMatchObject({ fontSize: 150, y: 160, height: 180, lineHeight: 1.2 });
  expect(small).toMatchObject({ fontSize: 20, y: 200, height: 100, lineHeight: 5 });
  expect(long).toMatchObject({ fontSize: 40, y: 200, height: 100, lineHeight: 1.3 });
});

test("text sizes stay within what a card can show", () => {
  const sizes = [1, 9999].map(
    (fontSize) =>
      applyDesign(fields, template, design, [box({ fieldId: "handle", fontSize })])
        .template.elements[0].fontSize,
  );
  expect(sizes).toEqual([8, 500]);
});

test("large text at the edge of the card is not cut off, and the preview agrees", () => {
  for (const y of [0, 1360]) {
    const edge = box({ fieldId: "handle", y, height: 40, fontSize: 100 });
    const [saved] = applyDesign(fields, template, design, [edge]).template.elements;
    const field = fields.find((candidate) => candidate.id === "handle")!;
    expect(saved).toEqual(createDesignElement(edge, field, 1, design));
    expect(saved).toMatchObject({ y: y === 0 ? 0 : 1280, height: 120, lineHeight: 1.2 });
  }
});

test("line spacing is used for long text, and three lines still fit", () => {
  const [usual, wide, extreme, short] = applyDesign(fields, template, design, [
    box({ fieldId: "funFact", height: 150 }),
    box({ fieldId: "funFact", height: 150, lineSpacing: 2 }),
    box({ fieldId: "funFact", lineSpacing: 99 }),
    box({ fieldId: "handle", lineSpacing: 2 }),
  ]).template.elements;
  expect(usual).toMatchObject({ lineHeight: 1.3, fontSize: 33 });
  expect(wide.lineHeight).toBe(2);
  expect(wide.fontSize! * 2 * 3).toBeLessThanOrEqual(150);
  expect(extreme.lineHeight).toBe(3);
  expect(short.lineHeight).toBeCloseTo(100 / 60);
});
