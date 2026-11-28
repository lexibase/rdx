---
'@lexibase/rdx': minor
'@lexibase/rdx-ui': minor
'@lexibase/rdx-next': patch
'@lexibase/create-rdx': minor
---

Show the wrap-lines action on every screen and name new sites after the project.

- The wrap-lines action in code block and diagram source headers is no longer
  limited to small screens. Wrapping still starts off.
- `getMdxComponents` accepts `{ wrapCode: true }` to start code blocks wrapped.
- `create-rdx` sets `metadata.applicationName` to the project name, exactly as
  typed, instead of `My documentation`.
- The **Open in Claude** and **Open in ChatGPT** prompt reads naturally with any
  site name. Its English text changed, so a translation of the previous prompt
  in `_labels.json` must be translated again; `rdx check` reports the old entry.
