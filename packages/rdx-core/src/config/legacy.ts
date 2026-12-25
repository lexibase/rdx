import { RdxConfigError } from './error.js'

/** RDX 7 options and where RDX 8 keeps each one. */
const moved: Record<string, string> = {
  title: 'site.name',
  description: 'site.description',
  lang: 'site.lang',
  basePath: 'site.basePath',
  'metadata.applicationName': 'site.name',
  'metadata.metadataBase': 'site.url',
  'metadata.since': 'site.since',
  'metadata.authors': 'seo.authors',
  'metadata.keywords': 'seo.keywords',
  'metadata.icons': 'seo.icons',
  'metadata.manifest': 'seo.manifest',
  'metadata.openGraph': 'seo.openGraph',
  'metadata.twitter': 'seo.twitter',
  search: 'docs.search',
  TOC: 'docs.toc',
  'editPage.baseUrl': 'docs.editLink',
  'syntaxHighlighting.languages': 'docs.code.languages',
  'syntaxHighlighting.themes': 'docs.code.themes',
  'theme.defaultTheme': "theme, e.g. theme: 'system'",
  'homepage.enabled': 'homepage: true or homepage: false',
  'homepage.component':
    'removed: homepage: true loads the default export of components/home.tsx',
  'homepage.translations':
    'removed: components/home.tsx receives t automatically',
  'homepage.title': 'removed: write it in components/home.tsx',
  'homepage.description': 'removed: write it in components/home.tsx',
  'homepage.buttons': 'removed: write them in components/home.tsx',
  'navbar.actions.github':
    "navbar.github, e.g. 'https://github.com/you/project'",
  'navbar.actions.showToggleMode': 'navbar.themeToggle',
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Name every RDX 7 option at once, so an upgrade needs a single pass. */
export function rejectLegacyOptions(config: Record<string, unknown>) {
  if ('docsDir' in config)
    throw new RdxConfigError(
      'docsDir is not configurable. Live documentation must be stored in docs/.'
    )
  const found: string[] = []
  function report(field: string, fallback?: string) {
    const destination = moved[field] ?? fallback
    if (destination) found.push(`  ${field} -> ${destination}`)
  }
  for (const field of [
    'title',
    'description',
    'lang',
    'basePath',
    'search',
    'TOC',
  ])
    if (field in config) report(field)
  for (const field of ['metadata', 'syntaxHighlighting'])
    if (record(config[field]))
      for (const key of Object.keys(config[field])) report(`${field}.${key}`)
    else if (field in config)
      report(field, field === 'metadata' ? 'site and seo' : 'docs.code')
  if ('editPage' in config)
    if (record(config.editPage)) report('editPage.baseUrl')
    else report('editPage', 'docs.editLink; remove it to hide the link')
  for (const field of ['theme', 'homepage'])
    if (record(config[field])) {
      const options = Object.keys(config[field])
      for (const key of options) report(`${field}.${key}`)
      if (!options.length) report(field, 'remove the empty object')
    }
  if (record(config.navbar) && 'actions' in config.navbar) {
    const { actions } = config.navbar
    if (record(actions) && Object.keys(actions).length)
      for (const key of Object.keys(actions)) report(`navbar.actions.${key}`)
    else report('navbar.actions', 'navbar.github and navbar.themeToggle')
  }
  if (found.length)
    throw new RdxConfigError(
      `RDX 8 reorganized these options:\n${found.join('\n')}\nSee "Migrating from RDX 7 to 8" in the RDX documentation: https://rdx-tool.vercel.app/docs`
    )
}
