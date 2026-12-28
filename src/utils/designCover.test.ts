import { expect, test } from "vitest";
import { getCoverArea, medianColor, readableOn } from "./designCover";

const pixel = (r: number, g: number, b: number, a = 255) => [r, g, b, a];
const repeat = (count: number, values: number[]) =>
  Array.from({ length: count }, () => values).flat();

test("text among the background does not change the background color", () => {
  expect(
    medianColor([...repeat(4, pixel(0, 0, 0)), ...repeat(6, pixel(230, 236, 255))]),
  ).toBe("#e6ecff");
});

test("a transparent area has no color to cover with", () => {
  expect(medianColor(repeat(3, pixel(0, 0, 0, 0)))).toBeNull();
});

test("text is dark on light colors and light on dark colors", () => {
  expect(readableOn("#e6ecff")).toBe("#000000");
  expect(readableOn("#a01010")).toBe("#ffffff");
});

test("covers stay on the card, and photos get a margin", () => {
  const design = { width: 1000, height: 1000 };
  const box = { x: 5, y: 100.4, width: 200, height: 50 };
  expect(getCoverArea(box, false, design)).toEqual({
    x: 5,
    y: 100,
    width: 200,
    height: 51,
  });
  expect(getCoverArea(box, true, design)).toEqual({
    x: 0,
    y: 90,
    width: 215,
    height: 71,
  });
});
