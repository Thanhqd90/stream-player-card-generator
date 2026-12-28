# Backlog

In priority order. `improve-step` takes the first open item. Reorder freely.
`[ask]` items wait for the user. Names in backticks are goals in `npm run sim`.

- [x] **save-warning** Saving fails silently when browser storage fills up. `saveEventToStorage` only logs to the console. Tell the operator that the event is not saved and to export the event JSON. (`save-failure-is-visible`)
- [x] **save-capacity** 100 photos do not fit in localStorage (about 5MB), so a reload loses them. Move events to IndexedDB, migrate the existing localStorage event, and keep the old copy until the new one is confirmed. An event that fails to load must not be overwritten by the default one. The simulation reads and seeds localStorage, so update its helpers. (`photos-survive-reload`)
- [x] **unsaved-close** While a save has failed or is still being written (`isWriting` or `pendingEvent` in `storage.ts`), ask before the tab is closed or reloaded (`beforeunload`).
- [x] **zip-renderer** ZIP export builds its own HTML in `ExportButtons.tsx` and ignores layer order, opacity, italics, letter spacing, text transform, border style, image fit and static images. Render `PlayerCard` instead. Failed cards are skipped silently: name them. (`zip-matches-single-export`)
- [ ] **csv-headers** `csv.ts` checks required columns by field id but reads values by label, so the README's own format loses achievements and fun facts. Accept both, ignoring case, spaces and punctuation. (`csv-readme-headers`)
- [ ] [ask] **fields-from-design** Requested by the user on 2026-12-27 as a possible first step in the app: upload the card template and get the fields generated from it. To settle first: which file type the design comes in. SVG text layers can be read in the browser; a flat PNG or JPG needs text recognition or an AI service; PSD needs a new dependency. Always let the operator review the detected fields before they are applied.
- [ ] [ask] **fields-from-spreadsheet** The same idea starting from the player spreadsheet: turn its column headers into fields and import the players in one go. Needs no new dependency. Confirm with the user whether this is wanted too.
- [ ] **csv-mapping** Spreadsheets arrive with headers like "Gamer Tag" or "Seed #". Recognise common names and let the operator map the rest before importing. (`csv-unfamiliar-headers`)
- [ ] **large-art** Backgrounds over 5MB are rejected although they get downscaled anyway. Accept and shrink them. (`large-background-accepted`)
- [ ] **transparency** `compressImageDataUrl` always writes JPEG, so transparent photos and logos turn black. (`transparent-photo-kept`)
- [ ] **photo-names** Photos for handles with characters that filenames cannot contain never match, and duplicate handles match only the last player. List players still missing a photo. (`photos-match-filenames`)
- [ ] **background-fit** Art of unknown size is always cropped to cover the card. Offer fit, fill and position controls beside "Match card to image size".
- [ ] **text-overflow** Long handles are cut off. Offer shrink-to-fit per text element and flag the cards that overflow.
- [ ] **reimport** Importing a corrected spreadsheet adds 100 duplicates. Offer to update players by handle and keep their photos.
- [ ] **security-updates** Update `next` and `eslint-config-next` to 16.5.3 and `papaparse` to 5.7.2: npm audit reports a critical advisory in the installed Next.js. Read the upgrade notes first.
- [ ] **deleted-player-edit** Deleting the player being edited leaves `editingPlayer` set in `page.tsx`, so saving the form does nothing and loses the entry.
- [ ] **preview-escaping** The new-tab preview writes the handle into HTML unescaped, so a handle or shared event file can break the page or run script.
- [ ] **event-import** Importing event JSON skips the migration for old versions and barely checks the contents.
- [ ] **clamp-size** `clampElementToBounds` limits width and height using the position before clamping, so elements off the edge shrink to 20px.
- [ ] **last-saved** "Last saved" never changes, because the save time is not put back into state. Show the last successful save, or "Not saved" after a failure, so it cannot contradict the save warning.
- [ ] **field-ids** Two custom fields with the same label get the same id and overwrite each other.
- [ ] **player-search** Finding one player among 100 means scrolling. Add search and a "missing photo" filter.
- [ ] **unsubmitted-form** Text typed into the player form but not yet submitted is lost without a question when the tab closes or another player is selected.
- [ ] **zip-progress** Exporting 100 cards takes about 20 seconds with no progress shown, and leaving the Players tab and coming back allows a second export to start. Show "37 of 100" and block double exports.
- [ ] **zip-broken-art** If the logo or another template image is broken, every card fails and the message blames 100 player photos. Name the template art instead and keep the list short.
- [ ] **zip-name-case** `Ace.png` and `ace.png` can both be in the ZIP and overwrite each other when extracted on Windows. Ignore case in `dedupeFileName`.
- [ ] **damaged-event** When a saved event is damaged, the operator gets a blank event with no explanation. Say so, and let them download the kept `damaged-event-*` copy.
- [ ] **two-tabs** With the event open in two tabs, an old tab can overwrite newer work. Warn the operator.
- [ ] [ask] **xlsx** Import .xlsx directly. Needs a new dependency.
