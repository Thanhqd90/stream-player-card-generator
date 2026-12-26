# Improvement log

Written by `improve-step`, newest run last.

Starting point, 2026-12-25: simulation 2/10, lint errors 17, no unit tests.

## Run 2026-12-25

At most 6 cycles, 45 minutes apart.

### Cycle 1, 18:48: save-warning
- **Operator notices:** a red banner when the browser could not save the event, with a button to export it. Before, the work was lost silently on reload.
- **Simulation:** 2/10 to 3/10 (`save-failure-is-visible`). First unit test added.
- **Review:** approved. Follow-ups added to the backlog: `unsaved-close`, and more detail on `last-saved`. The reviewer also raised unreadable saved events being overwritten, which `save-capacity` already covers.
- **For you to decide:** nothing.
