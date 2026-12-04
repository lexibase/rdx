---
'@lexibase/rdx': minor
'@lexibase/rdx-ui': minor
'@lexibase/rdx-next': patch
---

Give documentation pages a calmer, symmetric layout.

- Page content is at most 720px wide, a more comfortable line length. Code
  blocks wrap or scroll and tables scroll sideways as before.
- On wide screens, the page sits in the middle of the window, with the sidebar
  and the table of contents beside it, like a book. Scrolling over the empty
  space beside the sidebar scrolls the page.
- The sidebar no longer has a dividing line or separators between categories.
  The sidebar and the page fade in and out at their top and bottom edges while
  scrolling.
- With a table of contents on the page, **Edit this page** sits under the list
  instead of at the end of the page.
- The sidebar opens scrolled to the current page.
- Changelog entries use the same 720px width and, on wide screens, the same
  centered position as documentation pages.
- The documentation version button keeps one width across editions, so the
  navbar no longer shifts when readers switch versions.
- The default homepage preview drops its sidebar divider, matching the pages.
