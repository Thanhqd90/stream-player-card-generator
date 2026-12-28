# Backlog

In priority order. `improve-step` takes the first open item. Reorder freely.
`[ask]` items wait for the user. Names in backticks are goals in `npm run sim`.

- [x] **save-warning** Saving fails silently when browser storage fills up. `saveEventToStorage` only logs to the console. Tell the operator that the event is not saved and to export the event JSON. (`save-failure-is-visible`)
- [x] **save-capacity** 100 photos do not fit in localStorage (about 5MB), so a reload loses them. Move events to IndexedDB, migrate the existing localStorage event, and keep the old copy until the new one is confirmed. An event that fails to load must not be overwritten by the default one. The simulation reads and seeds localStorage, so update its helpers. (`photos-survive-reload`)
- [x] **unsaved-close** While a save has failed or is still being written (`isWriting` or `pendingEvent` in `storage.ts`), ask before the tab is closed or reloaded (`beforeunload`).
- [x] **zip-renderer** ZIP export builds its own HTML in `ExportButtons.tsx` and ignores layer order, opacity, italics, letter spacing, text transform, border style, image fit and static images. Render `PlayerCard` instead. Failed cards are skipped silently: name them. (`zip-matches-single-export`)
- [x] **fields-from-design** Confirmed by the user on 2026-12-27 as the first step in the app; their designs are PNG files of unknown size. On Setup: upload the PNG, the card takes its size, then the operator draws a box where each piece of information goes and names it or picks an existing field. Each box becomes a field (text, long text or photo) plus a template element in that place. Must accept PNGs over 5MB and keep them sharp. Must not silently replace an existing template: ask first, and make it one undo step. Boxes must land correctly when the image is shown scaled down. Add a simulation goal that draws a box on a scaled design and checks the resulting field and position. Automatic text detection is a later idea, not part of this.
- [ ] **design-sample-text** Confirmed by the user on 2026-12-27: they have no blank version of their design, so the sample text and photo in the picture show through behind the real ones. In the drawing dialog, cover what is under each box with the color found just around it, on by default, with a way to turn it off or pick another color per box. Paint it into the template's background image rather than the element, so a photo with rounded corners does not show the old one. Show the result while drawing. Also allow covering an area that gets no field. Keep the original image so covering can be changed until the template is created. Add a simulation goal: a design with sample text under a box exports without that text. A flat color will be visible on gradients or textures: say so in the dialog.
- [ ] **fields-from-spreadsheet** Confirmed by the user on 2026-12-27. When importing a CSV, match columns to fields by id or label, ignoring case, spaces and punctuation. This also fixes `csv.ts` checking required columns by id but reading values by label, which makes the README's own format lose achievements and fun facts (`csv-readme-headers`). Offer to turn the remaining columns into new fields, chosen by the operator before anything is imported. Add a simulation goal for a spreadsheet with an extra column.
- [ ] **design-box-style** The user's real card uses a serif italic font and a photo with rounded corners and a thin border. Let the operator set font, bold, italic, alignment and photo corners per box while drawing, instead of fixing each element later in the Template Editor.
- [ ] **csv-mapping** Spreadsheets arrive with headers like "Gamer Tag" or "Seed #". Recognise common names and let the operator map the rest before importing. (`csv-unfamiliar-headers`)
- [ ] **large-art** Backgrounds over 5MB are rejected although they get downscaled anyway. Accept and shrink them. (`large-background-accepted`)
- [ ] **transparency** `compressImageDataUrl` always writes JPEG, so transparent photos and logos turn black. (`transparent-photo-kept`)
- [ ] **photo-names** Photos for handles with characters that filenames cannot contain never match, and duplicate handles match only the last player. List players still missing a photo. (`photos-match-filenames`)
- [ ] **background-fit** Art of unknown size is always cropped to cover the card. Offer fit, fill and position controls beside "Match card to image size".
- [ ] **text-overflow** Long handles are cut off without warning, also in boxes drawn on a design. Offer shrink-to-fit per text element and flag the cards that overflow.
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
- [ ] **design-export-load** Measure the time, memory and file size of a 100-player ZIP with a design-sized card (up to 2400px, exported at 2x) and photos. Offer a smaller export size if it is too heavy.
- [ ] **second-photo-field** Bulk photo import only fills the first photo field. A new photo field drawn on a design stays empty. Suggest the existing field, or let the operator choose the target.
- [ ] **design-dialog-keys** Move focus into the drawing dialog, keep it there, and let Escape cancel.
- [ ] **damaged-event** When a saved event is damaged, the operator gets a blank event with no explanation. Say so, and let them download the kept `damaged-event-*` copy.
- [ ] **two-tabs** With the event open in two tabs, an old tab can overwrite newer work. Warn the operator.
- [ ] [ask] **xlsx** Import .xlsx directly. Needs a new dependency.
