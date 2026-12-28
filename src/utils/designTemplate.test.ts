import { expect, test } from "vitest";
import { createDefaultEvent } from "./defaultEvent";
import { applyDesign, DesignBox } from "./designTemplate";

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
