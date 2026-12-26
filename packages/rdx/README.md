# @lexibase/rdx

The main RDX documentation framework package. It supplies the `rdx` command,
configuration types, and compatible Next.js runtime and shared UI packages.

```ts
import { defineConfig } from '@lexibase/rdx'

export default defineConfig({
  site: { name: 'My documentation' },
})
```

Import the shared UI components in React files, such as your homepage. See the
[full list](https://rdx-tool.vercel.app/docs/canary/react-components):

```tsx
import { Home } from '@lexibase/rdx/ui/components/home'

export default function MyHome() {
  return <Home title="My project" />
}
```

Update the framework with `pnpm add @lexibase/rdx@latest`, then restart development
or rebuild and deploy production. This updates the selected compatible internal
packages, not your MDX, public files, custom components, or configuration.
Review release notes for manual migrations and Next.js/React peer requirements.
Optional plugins remain separate; updating the framework does not install them.

## Upgrading from 7.x

RDX 8 groups the options of `rdx.config.ts` by subject. Commands name every old
option and its new place. Follow
[Migrating from RDX 7 to 8](https://rdx-tool.vercel.app/docs/canary/migrating-7-to-8).

## Optional content languages

`pnpm rdx add i18n` installs and configures multilingual
documentation. The command uses `site.lang` as the primary language, asks for additional languages
and prepares `locale/<language>/docs/`. Versioning remains a separate plugin;
it captures all configured language trees in one snapshot operation.

## Requirements

Requires Node.js 24.11+ (24.x) or 26.13+ (26.x). `@lexibase/rdx-ui` is
internal and can change in any release: import components from `@lexibase/rdx/ui/`.
