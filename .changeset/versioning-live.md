---
'@lexibase/rdx': minor
'@lexibase/rdx-next': minor
'@lexibase/rdx-core': minor
'@lexibase/rdx-types': minor
'@lexibase/rdx-versioning': minor
---

Show only published editions with `versioning({ live: false })`.

- In production, the live documentation leaves the edition dropdown, search,
  the sitemap and `llms.txt`. `/docs/...` redirects temporarily to the same
  page in the current published edition.
- `rdx dev` still shows the live documentation for previewing the next release.
- The build fails with a clear message while no edition is active.
- Plugins can return `liveRedirect` from `setup` to replace the live docs with
  one of their editions.
