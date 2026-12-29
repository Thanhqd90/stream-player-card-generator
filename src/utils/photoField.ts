import { FieldDefinition } from "../types/player";

// The field that holds the player's photo. Other image fields are extras, such
// as a team logo.
export const findPhotoField = (fields: FieldDefinition[]) =>
  fields.find((field) => field.type === "image");
