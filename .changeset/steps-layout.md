---
'@lexibase/rdx-ui': patch
'@lexibase/rdx': patch
---

Make Steps fit its content and stop diff blocks from ending with an empty row.

- Steps takes the height of the current step instead of the tallest one, uses
  the full content width, and moves its previous and next controls to arrow
  buttons beside the progress bars. That header stays in view while a long step
  scrolls by. The left and right arrow keys change steps from anywhere in the
  card.
- Diff blocks no longer draw an empty row for the closing newline. The copied
  patch keeps it.
