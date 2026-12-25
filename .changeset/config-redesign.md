---
'@lexibase/create-rdx': major
'@lexibase/rdx': major
'@lexibase/rdx-core': major
'@lexibase/rdx-i18n': major
'@lexibase/rdx-next': major
'@lexibase/rdx-types': major
'@lexibase/rdx-ui': major
'@lexibase/rdx-versioning': major
---

Group the options of `rdx.config.ts` by subject.

- The groups are `site`, `navbar`, `homepage`, `docs`, `theme`, `seo` and
  `plugins`. RDX 7 options stop with an error that names their new place.
- Search and the table of contents are on by default.
- `homepage: true` shows `components/home.tsx`. The built-in homepage was
  removed.
- The languages plugin lists only the additional languages, by tag, and fills in
  their names. Translation folders are always named after the tag.
- `versionsFile` and `versionsDir` were removed from the versioning plugin.
- `navbar.github` takes the repository address; without it there is no button.
