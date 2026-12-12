---
'@lexibase/rdx': patch
'@lexibase/rdx-next': patch
---

Keep `rdx.config.ts` tidy when `rdx add` activates a plugin.

- A plugin list written one entry per line gets the new plugin on its own line,
  with the same indentation, instead of after the previous plugin's closing.
- The new import no longer leaves an extra blank line before the configuration.
- When `package.json` pins `@lexibase/rdx` to an exact version, the plugin is
  installed at an exact version too, instead of with a `^` range.
