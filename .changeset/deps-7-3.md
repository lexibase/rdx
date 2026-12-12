---
'@lexibase/rdx-next': patch
'@lexibase/create-rdx': patch
'@lexibase/rdx-core': patch
'@lexibase/rdx-ui': patch
---

Require cross-spawn 7.1.2 or later, which fixes command injection advisories on
Windows (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f). The CLI
and the project creator use it to run your package manager.

Update Shiki, lucide-react and tailwind-merge to their latest patch and minor
releases. The supported Next.js range is unchanged.
