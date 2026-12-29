import React, { useState } from "react";
import { FieldDefinition, Player } from "../types/player";
import { findPhotoField } from "../utils/photoField";
import { themeClasses } from "../utils/themeClasses";

interface PlayerListProps {
  players: Player[];
  fields: FieldDefinition[];
  selectedPlayerId: string | null;
  onSelectPlayer: (player: Player) => void;
  onDeletePlayer: (playerId: string) => void;
  onDuplicatePlayer: (player: Player) => void;
  onRemoveAllPlayers: () => void;
}

const PlayerList: React.FC<PlayerListProps> = ({
  players,
  fields,
  selectedPlayerId,
  onSelectPlayer,
  onDeletePlayer,
  onDuplicatePlayer,
  onRemoveAllPlayers,
}) => {
  const [search, setSearch] = useState("");
  const [onlyWithoutPhoto, setOnlyWithoutPhoto] = useState(false);

  if (players.length === 0) {
    return (
      <div className={`${themeClasses.panel} rounded-lg shadow-md p-6`}>
        <h3 className="text-lg font-semibold mb-4 text-slate-950 dark:text-slate-100">
          Players
        </h3>
        <p className={`text-center py-8 ${themeClasses.muted}`}>
          No players added yet. Add your first player using the form.
        </p>
      </div>
    );
  }

  const photoFieldId = findPhotoField(fields)?.id;
  const textFields = fields.filter(({ type }) => type !== "image");
  const hasPhoto = (player: Player) =>
    !!photoFieldId && !!player.values[photoFieldId];
  const withoutPhotoCount = players.filter((p) => !hasPhoto(p)).length;

  const term = search.trim().toLowerCase();
  const isFiltered = term !== "" || onlyWithoutPhoto;
  const shown = players
    .map((player, index) => ({ player, number: index + 1 }))
    .filter(
      ({ player }) =>
        !(onlyWithoutPhoto && hasPhoto(player)) &&
        (!term ||
          textFields.some(({ id }) =>
            player.values[id]?.toLowerCase().includes(term),
          )),
    );

  return (
    <div
      className={`${themeClasses.panel} rounded-lg shadow-md p-4 flex flex-col min-h-0`}
    >
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-semibold text-slate-950 dark:text-slate-100">
          Players ({players.length})
        </h3>
        <button
          onClick={() => {
            if (
              window.confirm(
                `Remove all ${players.length} players from this event? You can undo this with Ctrl+Z.`,
              )
            ) {
              onRemoveAllPlayers();
            }
          }}
          className="text-sm text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 hover:underline transition-colors"
          title="Remove all players"
        >
          Remove All
        </button>
      </div>

      <div className={`mb-3 space-y-2 text-sm ${themeClasses.label}`}>
        <input
          type="search"
          aria-label="Search players"
          placeholder="Search handle, location..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={`w-full rounded px-3 py-2 ${themeClasses.input}`}
        />
        {photoFieldId && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={onlyWithoutPhoto}
              onChange={(e) => setOnlyWithoutPhoto(e.target.checked)}
            />
            Without a photo ({withoutPhotoCount})
          </label>
        )}
        {isFiltered && shown.length > 0 && (
          <p role="status" className={themeClasses.muted}>
            Showing {shown.length} of {players.length}
          </p>
        )}
      </div>

      <div className="space-y-2 min-h-32 max-h-96 lg:max-h-none overflow-y-auto">
        {shown.length === 0 && (
          <div className={`py-6 text-center text-sm ${themeClasses.muted}`}>
            <p>No players match.</p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setOnlyWithoutPhoto(false);
              }}
              className="mt-1 text-blue-600 hover:underline dark:text-blue-400"
            >
              Show all players
            </button>
          </div>
        )}
        {shown.map(({ player, number }) => (
          <div
            key={player.id}
            className={`p-3 rounded-lg border cursor-pointer transition-colors ${
              selectedPlayerId === player.id
                ? "bg-blue-50 dark:bg-blue-900/20 border-blue-300 dark:border-blue-600"
                : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
            }`}
            onClick={() => onSelectPlayer(player)}
          >
            <div className="flex justify-between items-start">
              <div className="flex-1">
                <div className="font-medium text-slate-950 dark:text-slate-100">
                  <span className={`font-normal ${themeClasses.muted}`}>
                    {number}.
                  </span>{" "}
                  <span>{player.values.handle || "Unnamed Player"}</span>
                </div>
                <div className={`text-sm ${themeClasses.muted}`}>
                  Seed #{player.values.seed || "?"}
                </div>
                {player.values.location && (
                  <div className={`text-xs mt-1 ${themeClasses.muted}`}>
                    {player.values.location}
                  </div>
                )}
                {hasPhoto(player) && (
                  <div
                    className={`text-xs mt-1 text-green-600 dark:text-green-400 font-medium`}
                  >
                    ✓ Photo added
                  </div>
                )}
              </div>

              <div className="flex gap-2 ml-4">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDuplicatePlayer(player);
                  }}
                  className={`text-slate-400 dark:text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 p-1 rounded transition-colors`}
                  title="Duplicate player"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                    />
                  </svg>
                </button>

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (
                      window.confirm(
                        `Are you sure you want to delete ${player.values.handle || "this player"}?`,
                      )
                    ) {
                      onDeletePlayer(player.id);
                    }
                  }}
                  className={`text-slate-400 dark:text-slate-500 hover:text-red-600 dark:hover:text-red-400 p-1 rounded transition-colors`}
                  title="Delete player"
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default PlayerList;
