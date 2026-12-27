---
'@lexibase/create-rdx': major
'@lexibase/rdx': major
'@lexibase/rdx-core': major
'@lexibase/rdx-types': major
---

Report mistakes in the frontmatter of pages.

- `rdx check` and `rdx build` stop when a field has a value RDX cannot use, such as
  `order: "2"` or `highlighting: importnt`. These values used to be ignored.
- Unknown fields show a warning, with a suggestion when the name is close.
- `link_position` was removed: rename it to `order`. Published editions keep
  their order and are not checked.
