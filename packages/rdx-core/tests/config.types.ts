import { defineConfig } from '../src/config/index'
import type { RDXConfig, RdxCodeTheme, RdxPlugin } from '@lexibase/rdx-types'
import type { BundledTheme } from 'shiki/themes'

const publicConfig: RDXConfig = {
  site: { name: 'Shared config' },
}

// @ts-expect-error The site name belongs only in site.name.
defineConfig({ title: 'Old name', site: { name: 'Docs' } })

// @ts-expect-error The site name is required.
defineConfig({ site: {} })

// @ts-expect-error The site is required.
defineConfig({})
const plugin: RdxPlugin = {
  name: 'contract-test',
  apiVersion: 1,
  async setup({ rootDir, command, config }) {
    const context: [string, string, string] = [
      rootDir,
      command,
      config.site.name,
    ]
    void context
    return {
      runtimeFiles: ['meta/manifest.json'],
      sources: [
        {
          id: 'snapshot',
          label: 'Snapshot',
          docsDir: 'history',
          routePrefix: '1.0.0',
        },
      ],
    }
  },
  commands: [
    {
      name: 'snapshot',
      description: 'Create snapshot',
      async run({ args }) {
        const input: string[] = args
        void input
      },
    },
  ],
}
defineConfig({ ...publicConfig, plugins: [plugin] })

defineConfig({
  site: { name: 'Typed docs', url: 'https://docs.example.com' },
  navbar: {
    logo: () => null,
    github: 'https://github.com/example/docs',
    themeToggle: true,
  },
  homepage: true,
  docs: { toc: true, search: false, code: { themes: { dark: 'nord' } } },
  theme: 'dark',
  seo: {
    authors: [{ name: 'Team' }],
    openGraph: { type: 'website', images: [{ url: '/og.png', width: 1200 }] },
    twitter: { card: 'summary_large_image' },
  },
})

defineConfig({
  site: { name: 'Typed docs' },
  // @ts-expect-error The table of contents option must be boolean, not a string.
  docs: { toc: 'false' },
})

defineConfig({
  site: { name: 'Typed docs' },
  // @ts-expect-error Search indexing is managed by RDX, not public configuration.
  seo: { robots: { index: true } },
})

defineConfig({
  site: { name: 'Typed docs' },
  // @ts-expect-error The homepage is a file, components/home.tsx.
  homepage: { enabled: true },
})

defineConfig({
  site: { name: 'Typed docs' },
  // @ts-expect-error Unknown config keys must also be rejected by TypeScript.
  docsDirectory: 'content',
})

defineConfig({
  site: { name: 'Typed docs' },
  // @ts-expect-error Live documentation always uses docs/; its path is not configurable.
  docsDir: 'content',
})

defineConfig({
  site: { name: 'Typed docs' },
  // @ts-expect-error Theme values are a closed union.
  theme: 'purple',
})

defineConfig({
  site: { name: 'Typed docs' },
  // @ts-expect-error Plugins must support the current API version.
  plugins: [{ name: 'future', apiVersion: 2 }],
})

defineConfig({
  site: { name: 'Typed docs' },
  // @ts-expect-error Code themes are the names bundled with Shiki.
  docs: { code: { themes: { dark: 'github-drak' } } },
})

defineConfig({
  site: { name: 'Typed docs' },
  analytics: {
    script: 'https://cloud.umami.is/script.js',
    attributes: { 'data-website-id': 'abc123' },
  },
})

defineConfig({
  site: { name: 'Typed docs' },
  // @ts-expect-error Other services use their script tag.
  analytics: 'google',
})

// The published list must match Shiki's: an update that adds or removes a theme
// fails here until RdxCodeTheme is updated.
const everyBundledTheme = {} as Record<BundledTheme, true>
const everyCodeTheme: Record<RdxCodeTheme, true> = everyBundledTheme
const everyBundledThemeAgain: Record<BundledTheme, true> = everyCodeTheme
void everyBundledThemeAgain
