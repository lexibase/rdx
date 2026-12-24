---
'@lexibase/rdx': minor
'@lexibase/rdx-next': minor
'@lexibase/rdx-ui': minor
---

Keep the navbar and the sidebar in place when readers change pages.

- In generated projects, following a link replaces only the document and its
  table of contents. A long sidebar keeps its scroll position.
- A link cut by the edge of the sidebar moves just enough to be read in full.
- Each edition has its own route in `.rdx/`, prepared by the `rdx` command.
