import { expect, test } from "vitest";
import { FieldDefinition } from "../types/player";
import { findPhotoField } from "./photoField";

const image = (id: string, label: string): FieldDefinition => ({
  id,
  label,
  type: "image",
});
const logo = image("team_logo", "Team Logo");

test("the built-in photo field wins, wherever it is and whatever it is called", () => {
  expect(
    findPhotoField([logo, image("x", "Photo"), image("playerPhoto", "Face")])?.id,
  ).toBe("playerPhoto");
});

test("a field the user made is recognised by its name", () => {
  expect(findPhotoField([logo, image("pic", "Player photo")])?.id).toBe("pic");
});

test("otherwise the first image field is used, never a text field", () => {
  const text: FieldDefinition = { id: "t", label: "Photo credit", type: "text" };
  expect(findPhotoField([text, logo])?.id).toBe("team_logo");
  expect(findPhotoField([text])).toBeUndefined();
});
