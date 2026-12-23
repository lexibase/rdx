---
'@lexibase/rdx': patch
'@lexibase/rdx-next': patch
'@lexibase/create-rdx': patch
---

Fix project creation and `rdx add` with npm 12.

- Both commands stopped with `EALLOWSCRIPTS` when the user's npm configuration
  had an `allow-scripts` entry.
