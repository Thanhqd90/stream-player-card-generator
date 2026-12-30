import { FieldDefinition } from "../types/player";

// The field that holds the player's photo. Other image fields are extras, such
// as a team logo, and may be listed first.
export const findPhotoField = (fields: FieldDefinition[]) => {
  const images = fields.filter((field) => field.type === "image");
  return (
    images.find((field) => field.id === "playerPhoto") ??
    images.find((field) => /photo/i.test(field.label)) ??
    images[0]
  );
};
