---
'@lexibase/rdx': patch
'@lexibase/rdx-ui': patch
---

Let Markdown table cells wrap, so tables fit the 720px page.

- Cell text wraps like a paragraph instead of staying on one line, so a
  description column no longer makes the table scroll sideways.
- A single code token in a cell, such as a setting name, stays whole; longer
  code with spaces wraps between words. Tables that still need more room scroll
  inside their own area, as before.
