---
'@lexibase/create-rdx': minor
'@lexibase/rdx': minor
'@lexibase/rdx-core': minor
'@lexibase/rdx-next': minor
'@lexibase/rdx-types': minor
---

Count visits to your documentation with the new `analytics` option.

- `analytics: 'vercel'` turns on Vercel Web Analytics, without installing a package.
- `analytics: { script, attributes }` adds the script tag of another service, such
  as Umami or Cloudflare.
- Visits are counted only on the published site, never in `rdx dev`.
