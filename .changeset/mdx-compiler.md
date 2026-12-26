---
'@lexibase/rdx': patch
'@lexibase/rdx-core': minor
'@lexibase/rdx-next': minor
---

Compile pages with `@mdx-js/mdx` instead of `next-mdx-remote`, which is no longer maintained. Pages render the same and still never run JavaScript. An error in a page now names the file and shows the line.
