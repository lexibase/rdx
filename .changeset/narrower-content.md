---
'@lexibase/rdx': minor
'@lexibase/rdx-ui': minor
'@lexibase/rdx-next': patch
---

Give documentation pages a calmer, symmetric layout.

- Page content is at most 720px wide, a more comfortable line length. Code
  blocks wrap or scroll and tables scroll sideways as before.
- On wide screens, the page sits in the middle of the window, with the sidebar
  centered in the space on its left and the table of contents in the space on
  its right. Scrolling over the empty space beside the sidebar scrolls the page.
- The sidebar no longer has a dividing line or separators between categories.
  The sidebar and the page fade in and out at their top and bottom edges while
  scrolling.
- With a table of contents on the page, **Edit this page** sits under the list
  instead of at the end of the page.
- The sidebar opens scrolled to the current page.
- Changelog entries use the same 720px width and, on wide screens, the same
  centered position as documentation pages.
