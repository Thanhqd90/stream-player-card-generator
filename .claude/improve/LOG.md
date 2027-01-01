# Improvement log

Written by `improve-step`, newest run last.

Starting point, 2026-12-25: simulation 2/10, lint errors 17, no unit tests.

## Run 2026-12-25

At most 7 cycles (raised from 6 by the user on 2026-12-27), 45 minutes apart.

### Cycle 1, 18:48: save-warning
- **Operator notices:** a red banner when the browser could not save the event, with a button to export it. Before, the work was lost silently on reload.
- **Simulation:** 2/10 to 3/10 (`save-failure-is-visible`). First unit test added.
- **Review:** approved. Follow-ups added to the backlog: `unsaved-close`, and more detail on `last-saved`. The reviewer also raised unreadable saved events being overwritten, which `save-capacity` already covers.
- **For you to decide:** nothing.

### Cycle 2, 2026-12-27 21:10: save-capacity
- The loop was paused from 25 to 27 December, so this cycle started about two days late.
- **Operator notices:** 100 players with photos survive a reload. Events from older versions still open, and the old localStorage copy is kept as a backup.
- **Simulation:** 3/10 to 5/11 (`photos-survive-reload`, plus the new goal `old-save-still-opens`). The storage helpers now read IndexedDB, and `save-failure-is-visible` now forces a full disk. Lint errors 17 to 16.
- **Review:** approved. Follow-ups: `damaged-event`, `two-tabs`, and more detail on `unsaved-close`.
- **Known gap:** closing the tab while a large save is still being written can lose the last change. `unsaved-close` is next.
- **For you to decide:** nothing.

### Cycle 3, 2026-12-27 21:28: unsaved-close
- Started early at the user's request.
- **Operator notices:** the browser asks before closing or reloading the tab while a change is still being saved or could not be saved. It stays quiet when everything is saved.
- **Simulation:** 5/11 to 6/12 (new goal `unsaved-close-asks`, which failed before the fix). The simulation now records close prompts by type, because they have no text.
- **Review:** approved. Follow-up: `unsubmitted-form`.
- **For you to decide:** nothing.

### Cycle 4, 2026-12-27 21:32: zip-renderer
- Started early at the user's request.
- **Operator notices:** cards in the ZIP look exactly like the preview, including layers, opacity, text styling, logos and image fit. Cards that could not be exported are listed by player.
- **Simulation:** 6/12 to 8/13. The test card is now more realistic (photo, background, logo, layers), which raised the measured difference to 5.90% before the fix; it is 0.00% after. New goal `zip-names-failed-cards`, which failed before the fix.
- **Review:** approved. Follow-ups: `zip-progress`, `zip-broken-art`, `zip-name-case`.
- **For you to decide:** `fields-from-design` and `fields-from-spreadsheet`, the idea you added: which file type do the designs come in, and should the spreadsheet be able to create fields too?

### Decisions by the user, 2026-12-27
- Designs come as PNG. Build the draw-boxes version of `fields-from-design` in the next cycle.
- The spreadsheet should also be able to create fields. `csv-headers` is now part of `fields-from-spreadsheet`, because both need the same column matching.

### Cycle 5, 2026-12-27 21:39: fields-from-design
- Started early at the user's request.
- **Operator notices:** on Setup, upload the card design and draw a box where each piece of information goes. The card takes the size of the image, and each box becomes a field in that place. The preview now shows the whole card at any size.
- **Simulation:** 8/13 to 12/17 (new goals `fields-from-design`, `design-replace-asks`, `design-undo-is-safe`, `preview-shows-whole-card`). Failing simulation steps now stop after 8 seconds instead of 30.
- **Tried on a real design from the user** (1080 × 2048), with the sample text covered in a temporary copy: size, positions and text colour were right. It showed that long text came out too small, which is fixed. The image is not in the repository.
- **Review:** changes requested, then approved. Fixed: Ctrl+Z while drawing reverted the player import behind the dialog, and the preview cropped large cards. Follow-ups: `design-export-load`, `second-photo-field`, `design-dialog-keys`, `design-box-style`.
- **For you to decide:** `design-sample-text`: can you get designs without sample text?

- **Decided by the user, 2026-12-27:** no blank version of the design exists, so `design-sample-text` now comes before `fields-from-spreadsheet`.

### Cycle 6, 2026-12-27 21:47: design-sample-text
- Started early at the user's request.
- **Operator notices:** when drawing a box on a design, the sample text or photo underneath disappears, covered with the color around it. This can be turned off or recolored per box, and "No field, only cover" hides something without adding a field.
- **Simulation:** 12/17 to 13/18 (new goal `design-covers-sample-text`).
- **Tried on the user's real design**, unedited this time: all sample text and the photo were covered without visible traces.
- **Review:** approved. Follow-ups: `design-cover-color`, and more detail on `design-dialog-keys`.
- **For you to decide:** nothing.

### Cycle 7, 2026-12-27 21:51: fields-from-spreadsheet
- Started early at the user's request.
- **Operator notices:** spreadsheet columns fill the matching fields however they are written. For every other column they choose: a new field, an existing field, or leave it out. Players and new fields are one undo step.
- **Simulation:** 13/18 to 16/19 (`csv-readme-headers`, `csv-unfamiliar-headers`, new goal `csv-creates-fields`). `csv-unfamiliar-headers` now chooses a field for two columns, because the interface has that step now; it still checks every cell. Lint errors 16 to 14.
- **Review:** changes requested, then approved. Fixed: empty header cells became junk fields named `_1` and `_2`. Follow-ups: `csv-broken-files`, `csv-photo-column`.
- **For you to decide:** nothing.

### Run ended, 2026-12-27: 7 of 7 cycles done
- Simulation 2/10 at the start, 16/19 now. Lint errors 17 to 14. Unit tests 0 to 25.
- Still failing: `large-background-accepted`, `transparent-photo-kept`, `photos-match-filenames`. All three are in the backlog.
- Before relying on it at an event: try a full ZIP export with a real design (`design-export-load`), and install the Next.js security update (`security-updates`).
- Everything is on the local `auto-improve` branch. Nothing was pushed or merged.

## Run 2026-12-27, evening

Two single cycles requested by the user.

### Cycle 1, 21:55: security-updates
- **Changed:** `next` and `eslint-config-next` 16.2.4 to 16.5.3, `papaparse` 5.5.3 to 5.7.2. This removes their critical and high advisories, including remote code execution on Next.js servers running on Windows.
- **Operator notices:** nothing. Simulation 16/19 before and after.
- **Review:** approved. Follow-ups: `tool-security-updates`, `agents-file`.
- **For you to decide:** nothing.

### Cycle 2, 21:58: design-export-load
- A measurement only: no app code changed, so there was no review.
- **Result:** 100 cards of 1080 × 2048 with a photo each export in 27 seconds. All 100 were in the ZIP, and the first and last had the right size. Peak memory about 1GB, ZIP 502MB.
- The test photos were random noise, the worst case for file size. A card made from the user's real design was 3.4MB, so expect roughly 300 to 350MB.
- **Follow-ups:** `export-size`, `zip-memory`. `zip-progress` matters more now: 27 seconds pass without any sign of progress.
- **Run ended.**

## Run 2026-12-27, night

Two single cycles requested by the user.

### Cycle 1, 23:50: zip-progress
- **Operator notices:** the ZIP button counts "Exporting 37 of 100...", then says "Creating the ZIP file...". Leaving the tab and coming back shows the running export and no longer allows a second one.
- **Simulation:** 16/20 to 17/20 (new goal `zip-shows-progress`, which failed before). No other goal changed.
- **Review:** approved. Follow-ups: `zip-close-asks`, `zip-cancel`.
- **For you to decide:** nothing.

### Cycle 2, 23:58: export-size
- **Operator notices:** a "PNG size" choice above the export buttons: the design's own size, or twice that (still the default). It applies to single, preview and ZIP export, and is saved with the event.
- **Measured:** 100 cards of 1080 × 2048, same fixtures as before: 27.1s to 9.6s, ZIP 502MB to 148MB, peak memory 1073MB to 386MB.
- **Simulation:** 17/21 to 18/21 (new goal `export-size-choice`, which failed before). No other goal changed.
- **Review:** approved. Follow-up: `export-size-undo`.
- **For you to decide:** nothing.
- **Run ended.** Still failing: `large-background-accepted`, `transparent-photo-kept`, `photos-match-filenames`.

## Run 2026-12-28

Three single cycles requested by the user: the three goals that still fail.

### Cycle 1, 06:55: photo-names
- **Operator notices:** photos match whatever stands in for characters like `/` or `"`. Every unused file has a reason, and players still without a photo are listed after an upload.
- **Behavior change:** if two players share a handle, their photo is skipped with a reason. Before, the last of them silently got it.
- **Simulation:** 18/22 to 20/22 (`photos-match-filenames`, new goal `missing-photos-listed`). The photo upload there now also includes an unreadable HEIC file.
- **Review:** changes requested, then approved. Fixed: an unreadable `Alex.heic` kept `Alex.jpg` from being used. Follow-up: `photo-help`.
- **For you to decide:** nothing.

### Cycle 2, 07:10: transparency
- **Operator notices:** cut-out photos and logos keep their transparent background, from the bulk upload and from the crop dialog. File sizes stay about the same (141KB, was 135KB as JPEG).
- **Simulation:** 20/22 to 21/22. `transparent-photo-kept` is stricter now: it checks real pixels, for both ways to add a photo.
- **Review:** approved. Follow-up: `transparency-safari`.
- **For you to decide:** nothing. Cut-outs imported before this fix need to be uploaded again.

### Cycle 3, 07:20: large-art
- **Operator notices:** the Card Background upload has no 5MB limit any more, and keeps art sharp up to 2400px (was shrunk to 1200px).
- **Simulation:** 21/22 to 22/22. `large-background-accepted` is stricter now: the art must keep its full size.
- **Review:** approved. Follow-up: `background-retry`.
- **For you to decide:** nothing. Backgrounds uploaded there before this fix stay at 1200px until they are uploaded again.
- **Run ended.** All 22 goals pass. Nothing was pushed or merged.

## Run 2026-12-28, afternoon

A single cycle requested by the user.

### Cycle 1, 15:21: design-box-style
- **Operator notices:** while drawing, each text box has a font, bold, italic and alignment, and each photo box has rounded corners and a border. The design shows a live sample drawn by the same code as the card. New boxes start with the font chosen last.
- **Tried on the user's real design:** font style, photo corners and border now match closely. What differs is text size and bold on the smaller lines.
- **Simulation:** 22/23 to 23/23 (new goal `design-box-style`, which failed before).
- **Review:** changes requested, then approved. Fixed: Ctrl+Z while typing in the border field deleted a box. Follow-ups: `design-text-size`, `design-undo-styles`, `fonts-not-loaded`.
- **For you to decide:** nothing.
- **Run ended.** Not pushed or merged.

## Run 2026-12-28, evening

A single cycle requested by the user.

### Cycle 1, 21:57: design-text-size
- **Operator notices:** every text box has a size in pixels, shown live while drawing. Emptying it goes back to the automatic size. Text larger than its box stays where it was drawn instead of being cut off.
- **Tried on a real design:** the text sizes can now be matched. Line spacing of long text still differs slightly.
- **Simulation:** 23/24 to 24/24 (new goal `design-text-size`, which failed before).
- **Review:** changes requested, then approved. Fixed: enlarged text at the edge of the card was cut off and differed from the preview. Follow-ups: `long-names-cut`, `long-text-cut`, `design-line-spacing`.
- **For you to decide:** nothing.
- **Run ended.** The user asked for a pull request with this and the previous cycle.

## Run 2026-12-28, night

Unattended, up to 6 cycles, local commits only. Pull request 2 is open and is left alone.

### Cycle 1, 22:01: long-names-cut and long-text-cut
- **Two items in one cycle:** same cause, same fix.
- **Operator notices:** a name, location or story too long for its box shrinks until all of it is visible, in the preview, the PNG and the ZIP. Text that already fits looks as before.
- **Simulation:** 24/25 to 25/25 (new goal `long-text-fits`, which failed before).
- **Review:** approved. Follow-ups: `tiny-text-list`, `box-lower-than-line`.
- **For you to decide:** nothing. In the drawing dialog the samples do not shrink, because they show field names and not real players.

### Cycle 2, 22:49: tiny-text-list
- **Operator notices:** above the export buttons, a list names the players and fields whose text shrank until it is too small to read (under 2% of the card width, 10px on a 500px card). It updates after changes and never blocks an export.
- **With 100 players who all have long text:** the list is there in under a second and the page keeps responding.
- **Simulation:** 25/26 to 26/26 (new goal `tiny-text-listed`, which failed before).
- **Review:** approved. Follow-up: `tiny-text-open`.
- **For you to decide:** nothing.

### Cycle 3, 23:37: box-lower-than-line
- **Operator notices:** text in a box that is lower than its line no longer loses the bottom of its letters. It moves up and shrinks just enough. All players get the same size, whatever letters are in their name. The default card looks as before.
- **Simulation:** 26/27 to 27/27 (new goal `low-box-shows-letters`, which failed before).
- **Review:** approved, no follow-up worth a backlog item.
- **For you to decide:** nothing. A template that relied on cut-off letters now shows smaller text there; a higher box brings the size back.

### Cycle 4, 00:24: tiny-text-open
- **Operator notices:** clicking a name in the list of unreadable text opens that player with the cursor in the text to shorten. Players with the same handle or none are told apart by their place in the player list.
- **Simulation:** 27/28 to 28/28 (new goal `tiny-text-opens-player`, which failed before).
- **Review:** approved. Follow-ups: `list-numbers`, `tiny-text-deleted-field`.
- **Backlog:** `text-overflow` is ticked, because cycles 1 and 2 covered it. `unsubmitted-form` and `reimport` moved to the top, because both cost the operator work.
- **For you to decide:** nothing.

### Cycle 5, 01:13: unsubmitted-form and deleted-player-edit
- **Two items in one cycle:** both came from the same form state.
- **Operator notices:** text typed for a player is no longer lost. It survives switching tabs, the app asks before another player replaces it, and the browser asks before the page closes. After deleting the player in the form, the next player typed is added normally.
- **Simulation:** 28/29 to 29/29 (new goal `typed-text-is-kept`, which failed before). Lint errors 14 to 13, baseline lowered.
- **Review:** changes requested, then approved. Fixed: with an event file without an id, the new form accepted no typing. Follow-ups: `replace-event-asks`, `photo-input-stays`, `missing-ids`.
- **For you to decide:** nothing. "Cancel" still discards without asking.

### Cycle 6, 02:01: reimport
- **Operator notices:** when a spreadsheet holds players who are already in the event, the app offers to update them and add only the new ones. Photos stay, and empty cells change nothing. Players who are not in the file are kept and named. Adding everyone as new players is still possible.
- **Simulation:** 29/30 to 30/30 (new goal `csv-updates-players`, which failed before).
- **Review:** approved. Follow-ups: `reimport-shared-handles`, `reimport-preview`.
- **For you to decide:** clearing a cell in the spreadsheet does not clear it in the app. That protects texts typed in the app, but a removed achievement has to be removed by hand.

**Run ended** after 6 of 6 cycles, none parked. The simulation went from 24 to 30 goals and all pass. The commits are local: not pushed and not in pull request 2.

## Run 2026-12-29, night

Unattended, asked for by the user for the next 4 hours. Up to 6 cycles, local commits only.

### Cycle 1, 02:54: reimport-preview and reimport-shared-handles
- **Two items in one cycle:** both are about the same panel.
- **Operator notices:** before a corrected spreadsheet changes anything, the app names the new players, those missing from the file, and the rows left out because their handle is shared. A corrected handle can be linked to the old player, so the photo stays. The button is off when there is nothing to update.
- **Simulation:** 30/31 to 31/31 (new goal `csv-links-corrected-handle`, which failed before).
- **Review:** approved. Follow-ups: `reimport-duplicates`, `reimport-details`.
- **Backlog order:** what the user notices most on event day comes first now.
- **For you to decide:** nothing.

### Cycle 2, 03:08: design-line-spacing
- **Operator notices:** boxes for long text have a line spacing setting. The samples show three lines, so the spacing can be compared with the design while drawing. The automatic text size takes it into account.
- **Tried on a real design:** a spacing of 1.5 matches. The box has to be high enough for the lines, or the text shrinks a little.
- **Simulation:** 31/32 to 32/32 (new goal `design-line-spacing`, which failed before).
- **Review:** approved. Follow-ups: `design-sample-fit`, `editor-line-height`.
- **For you to decide:** nothing.

### Cycle 3, 03:20: player-search and list-numbers
- **Two items in one cycle:** both change the player list.
- **Operator notices:** the player list has a search over all texts, a "Without a photo" filter with a count, and row numbers. It scrolls in one area, with the search always in view.
- **Bug found by the simulation:** two actions within 0.6 seconds became one undo step, so one undo after a quick import could also take back the photos. Imports, saving, adding, copying or deleting a player, and applying a design are now steps of their own.
- **Simulation:** 32/33 to 35/35 (new goals `player-search`, `photo-filter-ignores-logos` and `imports-undo-separately`, which all failed before).
- **Review:** changes requested, then approved. Fixed: a team logo counted as a player photo. Follow-ups: `list-height`, `undo-steps-editor`, `photo-field-order`.
- **For you to decide:** nothing.

### Cycle 4, 04:07: zip-close-asks and zip-cancel
- **Two items in one cycle:** both depend on knowing that an export is running.
- **Operator notices:** the browser asks before the page closes or reloads during a ZIP export. A "Cancel export" button stops it. Progress and the button are also shown on the other tabs, with a note that changes made meanwhile are not in the ZIP.
- **Simulation:** 35/37 to 37/37 (new goals `zip-close-asks` and `zip-can-be-cancelled`, which failed before).
- **Review:** approved. Follow-up: `zip-bar`.
- **For you to decide:** nothing.

### Cycle 5, 04:55: undo-steps-editor, and a bug found on the way
- **Bug found while reading the code:** with a box selected in the Template Editor, Backspace in one of its fields deleted the whole box, and the arrow keys moved it. Fixed first, because it could cost the operator work without being noticed.
- **Operator notices:** typing in the editor's fields only changes that field. Adding, copying or deleting fields and boxes, and changing the background, are undone one at a time.
- **Simulation:** 37/39 to 39/39 (new goals `editor-typing-is-safe` and `editor-undoes-one-click`, which failed on the old code). Lint errors 13 to 12, baseline lowered.
- **Review:** approved. Follow-ups: `locked-box-keys`, `undo-steps-rest`.
- **For you to decide:** nothing.

### Cycle 6, 05:41: list-height
- **Operator notices:** the player list follows the height of the window, so "+ Add New Player" stays in view on a small laptop. A large screen shows more players at once. The duplicate "Players" heading is gone.
- **Simulation:** 39/40 to 40/40 (new goal `player-list-fits-laptop`, which failed before).
- **Review:** approved. Follow-up: `list-height-short`.
- **For you to decide:** nothing.

**Run ended** after 6 of 6 cycles, none parked. All 40 goals pass. The commits are local: not pushed or merged. The live site still has the Backspace bug from cycle 5.

## Run 2026-12-30, morning

### Cycle 1, 07:08: photo-field-order
- **Order:** taken before `list-height-short`, as announced to the user.
- **Operator notices:** with a team logo field listed first, bulk photos now go into the player photo, and the "Without a photo" count looks at the right field.
- **Simulation:** 40/41 to 41/41 (new goal `photos-skip-logo-field`, which failed before).
- **Review:** approved. Follow-ups: `photo-target-shown`, `photos-in-logo`.
- **For you to decide:** nothing.

### Cycle 2, 07:12: card-size-scales
- **Reported by the user** with a screenshot, so taken before `locked-box-keys`.
- **Operator notices:** choosing another card size takes the boxes, text, borders and photos along. Photos and circles are not distorted. "Scale boxes with the card" can be turned off. Trying several sizes in a row does not wear the layout down. Width and Height take effect on Enter or when leaving the field; before, typing 1000 gave 50000.
- **Simulation:** 41/42 to 42/42 (new goal `card-size-scales-boxes`, which failed before).
- **Review:** approved. Follow-ups: `card-size-rest`, `low-text-in-boxes`, `static-label-sample`.
- **For you to decide:** nothing.

### Cycle 3, 07:30: low-text-in-boxes
- **Spacing:** the user asked for shorter waits in this run, so cycles follow each other directly.
- **Operator notices:** text sits in the middle of the achievement boxes and pills instead of on the bottom edge, also on existing cards.
- **Simulation:** 42/43 to 43/43 (new goal `low-box-text-centered`, which failed before).
- **Review:** approved. Follow-up: `low-box-rest`.
- **For you to decide:** nothing.

### Cycle 4, 07:31: locked-box-keys
- **Operator notices:** Delete, Backspace and the arrow keys no longer remove or move a locked box in the Template Editor.
- **Simulation:** 43/44 to 44/44 (new goal `locked-box-is-safe`). Its first version did not reach the box, so it was corrected and then confirmed to fail on the old code.
- **Review:** approved. Follow-up: `locked-delete-button`.
- **For you to decide:** nothing.

### Cycle 5, 07:34: card-size-rest
- **Operator notices:** going to another card shape and back gives the text its old size again, also after moving a box, changing tabs or reloading. Before, a 36px name came back at 14.5px. Single-line text stays centered when the card gets taller. Width and Height stop at 2400.
- **Saved events:** the template has a new optional `designSize`. Older events work without it.
- **Simulation:** 44/45 to 45/45 (new goal `card-size-and-back`, which failed before).
- **Review:** first asked for a change (photos at the edge could hang off the card after changing shape), then approved. Follow-up: `card-size-hints`.
- **For you to decide:** nothing.

### Cycle 6, 07:37: static-label-sample
- **Seen in the user's screenshot.** Widened slightly: all boxes said "Sample Text", not only the fixed labels.
- **Operator notices:** without players, each box in the Template Editor shows the name of its field, fixed labels show their own text, and logos are visible.
- **Simulation:** 45/46 to 46/46 (new goal `editor-names-boxes`, which failed before). `card-size-and-back` now picks the first box by position, because the text it looked for is gone.
- **Review:** approved. Follow-up: `unnamed-field-box`.
- **For you to decide:** nothing.

**Run ended** after 6 of 6 cycles, none parked. All 46 goals pass. Cycles 1 and 2 are live (pull request 4). Cycles 3 to 6 are local commits, not pushed or merged.

## Run 2026-12-31, morning
- **Order:** items that can lose work or spoil an export were moved to the top. Cycles follow each other directly, as the user asked in the last run.

### Cycle 1, 10:28: zip-name-case
- **Operator notices:** cards of players such as "Ace" and "ace" no longer overwrite each other when the ZIP is extracted on Windows or Mac. The second is called "ace (2).png".
- **Simulation:** 46/46 before and after; the item has unit tests that failed before. `zip-can-be-cancelled` failed once under load because of a 2 second click limit. It now has the normal 8 seconds and checks the same things.
- **Review:** approved. Follow-ups: `zip-reserved-names`, `zip-names-explained`.
- **For you to decide:** nothing.

### Cycle 2, 10:30: field-ids
- **Operator notices:** two custom fields with the same name keep separate values. Before, typing in one changed the other, and deleting one deleted both.
- **Simulation:** 46/47 to 47/47 (new goal `same-name-fields-separate`, which failed before).
- **Review:** approved. Follow-ups: `same-field-names`, `deleted-field-returns`.
- **For you to decide:** nothing.

### Cycle 3, 10:31: missing-ids and event-import
- **Two items in one cycle:** both are solved by one function that every loaded or imported event passes through (`readEvent`).
- **Operator notices:** a broken event file is refused with a message. Before, it could take the whole page down. Event files from the first versions open with their players. Players, fields and boxes without an id, or with the same one, can be told apart; fields that shared a value both keep it.
- **Simulation:** 47/48 to 48/48 (new goal `event-files-are-checked`, which failed before). Lint errors 12 to 11, baseline lowered.
- **Review:** first asked for a change: events of version 2 lost all player data in the conversion, on import (new) and when opened from the oldest storage (since long ago). Fixed with tests, then approved. Follow-ups: `import-summary`, and `damaged-event` was already listed.
- **For you to decide:** nothing.

### Cycle 4, 10:35: preview-escaping
- **Operator notices:** nothing, unless a handle from a sign-up form or shared event file contained code. That code ran in the preview tab and could reach the app. Now it is shown as plain text.
- **Simulation:** 48/49 to 49/49 (new goal `preview-tab-is-safe`, which failed before: the code ran).
- **Review:** approved, no follow-ups.
- **For you to decide:** nothing.

### Cycle 5, 10:36: last-saved
- **Operator notices:** "Last saved" shows the time of the last real save, and "Not saved" when saving fails. Before, it stayed at the time the event was opened.
- **Simulation:** 49/50 to 50/50 (new goal `last-saved-is-true`, which failed before).
- **Review:** approved. Follow-up: `not-saved-since`; `two-tabs` was already listed.
- **For you to decide:** nothing.

### Cycle 6, 10:37: damaged-event
- **Operator notices:** if a saved event is too damaged to open, a notice says so and offers the copy the app kept, for download or deletion. It stays until the copy is deleted. Before, the operator only saw an empty event.
- **Simulation:** 50/51 to 51/51 (new goal `damaged-event-is-offered`, which failed before).
- **Review:** approved. Follow-up: `damaged-event-rest`.
- **For you to decide:** nothing.

**Run ended** after 6 of 6 cycles, none parked. All 51 goals pass. The commits are local: not pushed or merged.
