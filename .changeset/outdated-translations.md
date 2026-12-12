---
'@lexibase/rdx': minor
'@lexibase/rdx-next': minor
'@lexibase/rdx-core': minor
'@lexibase/rdx-types': minor
'@lexibase/rdx-ui': minor
---

Warn readers and authors when a translation falls behind its original page.

- `rdx i18n mark <file...>` (or `--all`) records in the translation's
  frontmatter a `sourceHash`: a fingerprint of the original's title, description
  and content. Line endings and trailing spaces do not count.
- When the original changes afterwards, the translated page opens with an
  **Outdated translation** Callout linking to the original and, with
  `contributionUrl`, to **Translate this page**. The translation stays as
  written.
- `rdx check` reports `[warning: outdated-translation]` for each live
  translation behind its original. Translations without `sourceHash` are not
  compared.
