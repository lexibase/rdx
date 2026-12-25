---
'@lexibase/create-rdx': major
'@lexibase/rdx': major
'@lexibase/rdx-core': major
'@lexibase/rdx-next': major
'@lexibase/rdx-types': minor
'@lexibase/rdx-ui': minor
---

Use your own React components in `.mdx` pages.

- Named exports of `components/mdx.tsx` are available in every page, without an
  import or an option in `rdx.config.ts`.
- Props accept text, numbers, `true`, `false`, lists, and objects. Pages still do
  not run JavaScript.
- `rdx check` and `rdx build` stop on unknown components and on code that RDX
  used to remove from pages without a message.
- With the versioning plugin, each edition keeps its own copy of the components.
