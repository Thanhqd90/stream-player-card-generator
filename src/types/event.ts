import { Player, FieldDefinition } from "./player";
import { CardTemplate } from "./template";

export interface ImportedFont {
  name: string;
  url: string;
}

export type ExportScale = 1 | 2;

export interface SavedEvent {
  version: number;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  fields: FieldDefinition[];
  template: CardTemplate;
  players: Player[];
  fonts: ImportedFont[];
  selectedPlayerId?: string;
  // Exported PNG size relative to the template. Missing means 2, the size used
  // before this could be chosen.
  exportScale?: ExportScale;
}
