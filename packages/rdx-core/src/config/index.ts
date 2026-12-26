import path from 'node:path'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'

import { bundledThemes } from 'shiki/themes'

import { rejectLegacyOptions } from './legacy.js'
import { validateSeo } from './seo.js'
import { RdxConfigError } from './error.js'
import { resolveLocalization } from './localization'
import { boundedProjectPath, resolveProjectPath } from './paths'
import { hydrateSourceLocalizations } from './source-localization'
import { labelsFile, readLabels } from './labels'

import type {
  RDXConfig,
  RdxContentSource,
  RdxPlugin,
  RdxPluginCommand,
  RdxProject,
  ResolvedRdxConfig,
} from '@lexibase/rdx-types'

export { RdxConfigError } from './error.js'
export {
  changelogPluginName,
  getChangelogDirectory,
  getChangelogFiles,
  isChangelogVersion,
  readChangelog,
} from './changelog'
export { resolveProjectPath } from './paths'
export {
  editionLocaleFolder,
  normalizeLocalization,
  readFrozenLocales,
} from './localization'
export {
  labelsFile,
  labelsFileName,
  parseLabels,
  readLabels,
  readLabelsFile,
  translateLabel,
} from './labels'
export { collectSnapshotContributions } from './snapshots'
export { getContentSources } from '../project/localization'
export { getEditPageHref } from './edit-page'
export {
  createDocumentDateReader,
  builtDocumentDatesFilename,
  readDocumentDate,
  collectSnapshotDocumentDates,
  getSnapshotDocumentDate,
  snapshotDatesFilename,
} from './document-dates'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function object(value: unknown, field: string) {
  if (!record(value)) throw new RdxConfigError(`${field} must be an object.`)
  return value
}

function text(value: unknown, field: string, allowEmpty = false): string {
  if (typeof value !== 'string' || (!allowEmpty && !value.trim())) {
    throw new RdxConfigError(
      `${field} must be ${allowEmpty ? 'a string' : 'a non-empty string'}.`
    )
  }
  return value
}

function component(value: unknown, field: string) {
  if (
    typeof value !== 'function' &&
    !(
      record(value) &&
      [
        Symbol.for('react.memo'),
        Symbol.for('react.forward_ref'),
        Symbol.for('react.lazy'),
      ].includes(value.$$typeof as symbol)
    )
  )
    throw new RdxConfigError(
      `${field} must be an imported React component, not JSX.`
    )
}

function keys(
  value: Record<string, unknown>,
  allowed: string[],
  field: string
) {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key))
      throw new RdxConfigError(`unknown option ${field}${key}.`)
  }
}

function boolean(value: unknown, field: string) {
  if (value !== undefined && typeof value !== 'boolean')
    throw new RdxConfigError(`${field} must be a boolean.`)
}

function group(value: unknown, field: string, allowed: string[]) {
  if (value === undefined) return {}
  const options = object(value, field)
  keys(options, allowed, `${field}.`)
  return options
}

const themes = ['system', 'dark', 'light']

/** The host and its path are separate options, so each has a single source. */
function siteUrl(value: unknown) {
  const source = text(value, 'site.url')
  const url = URL.parse(source)
  if (
    !/^https?:\/\//i.test(source) ||
    /[\s\\]/.test(source) ||
    !url ||
    url.username ||
    url.password
  )
    throw new RdxConfigError(
      'site.url must be an absolute HTTP(S) URL without credentials, e.g. https://docs.example.com.'
    )
  if (url.pathname !== '/' || url.search || url.hash)
    throw new RdxConfigError(
      `site.url must be only the address, e.g. ${url.origin}. Set the folder of the site in site.basePath.`
    )
}

function httpUrl(value: unknown, field: string, message: string) {
  const source = text(value, field)
  const url = URL.parse(source)
  if (
    !/^https?:\/\//i.test(source) ||
    /[\s\\]/.test(source) ||
    !url ||
    url.username ||
    url.password
  )
    throw new RdxConfigError(message)
  return url
}

function validateSite(value: unknown) {
  if (value === undefined)
    throw new RdxConfigError(
      "site.name is required, e.g. site: { name: 'My documentation' }."
    )
  const site = object(value, 'site')
  keys(
    site,
    ['name', 'url', 'basePath', 'description', 'lang', 'since'],
    'site.'
  )
  text(site.name, 'site.name')
  if (site.url !== undefined) siteUrl(site.url)
  if (
    site.basePath !== undefined &&
    (typeof site.basePath !== 'string' ||
      !/^(?:\/[A-Za-z0-9._~-]+)+$/.test(site.basePath) ||
      site.basePath
        .split('/')
        .some((segment) => segment === '.' || segment === '..'))
  )
    throw new RdxConfigError(
      'site.basePath must start with / and contain URL-safe path segments without a trailing slash.'
    )
  if (site.description !== undefined)
    text(site.description, 'site.description', true)
  if (site.lang !== undefined) text(site.lang, 'site.lang')
  if (
    site.since !== undefined &&
    (typeof site.since !== 'number' ||
      !Number.isInteger(site.since) ||
      site.since < 1 ||
      site.since > new Date().getFullYear())
  )
    throw new RdxConfigError(
      'site.since must be a positive integer no later than the current year.'
    )
}

function validateNavbar(value: unknown) {
  const navbar = group(value, 'navbar', [
    'title',
    'logo',
    'github',
    'themeToggle',
  ])
  if (typeof navbar.logo === 'string') {
    if (
      !/^\/(?!\/)/.test(navbar.logo) ||
      /[\s\\\0]/.test(navbar.logo) ||
      new URL(navbar.logo, 'https://rdx.invalid').pathname === '/'
    )
      throw new RdxConfigError(
        "navbar.logo must be a root-relative image path from public/, e.g. '/images/logo.png', or an imported React component."
      )
  } else if (navbar.logo !== undefined) component(navbar.logo, 'navbar.logo')
  if (navbar.title !== undefined) text(navbar.title, 'navbar.title', true)
  if (navbar.github !== undefined)
    httpUrl(
      navbar.github,
      'navbar.github',
      'navbar.github must be an absolute HTTP(S) repository URL. Remove the option to hide the button.'
    )
  boolean(navbar.themeToggle, 'navbar.themeToggle')
}

function validateDocs(value: unknown) {
  const docs = group(value, 'docs', ['search', 'toc', 'editLink', 'code'])
  boolean(docs.search, 'docs.search')
  boolean(docs.toc, 'docs.toc')
  if (docs.editLink !== undefined) {
    const message =
      'docs.editLink must be an absolute HTTP(S) edit URL without credentials, a query, or a fragment.'
    httpUrl(docs.editLink, 'docs.editLink', message)
    if (/[?#]/.test(docs.editLink as string)) throw new RdxConfigError(message)
  }
  const code = group(docs.code, 'docs.code', ['languages', 'themes'])
  const syntaxThemes = group(code.themes, 'docs.code.themes', ['light', 'dark'])
  for (const [mode, value] of Object.entries(syntaxThemes)) {
    const field = `docs.code.themes.${mode}`
    const name = text(value, field)
    if (!Object.hasOwn(bundledThemes, name))
      throw new RdxConfigError(
        `${field} must name a bundled Shiki theme. Unknown theme "${name}".`
      )
  }
  const languages = object(
    code.languages === undefined ? {} : code.languages,
    'docs.code.languages'
  )
  for (const [name, filename] of Object.entries(languages)) {
    const field = `docs.code.languages.${name}`
    if (
      !/^[a-z0-9][a-z0-9_+-]*$/.test(name) ||
      [
        'ansi',
        'diff',
        'folder',
        'mermaid',
        'plain',
        'plaintext',
        'text',
        'txt',
      ].includes(name)
    )
      throw new RdxConfigError(
        `${field} must use a lowercase, non-reserved fence name.`
      )
    if (!text(filename, field).endsWith('.json'))
      throw new RdxConfigError(`${field} must point to a TextMate JSON file.`)
  }
}

const scriptAttributes = [
  'id',
  'type',
  'integrity',
  'crossorigin',
  'referrerpolicy',
]

function validateAnalytics(value: unknown) {
  if (value === undefined || value === 'vercel') return
  if (!record(value))
    throw new RdxConfigError(
      "analytics must be 'vercel' or an object, e.g. { script: 'https://example.com/script.js' }."
    )
  keys(value, ['script', 'attributes'], 'analytics.')
  const message =
    'analytics.script must be an absolute HTTP(S) URL or a root-relative path from public/, not a complete <script> tag.'
  const source = text(value.script, 'analytics.script')
  if (!/^\/(?!\/)/.test(source)) httpUrl(source, 'analytics.script', message)
  else if (/[\s\\]/.test(source)) throw new RdxConfigError(message)
  const attributes = object(value.attributes ?? {}, 'analytics.attributes')
  for (const [name, content] of Object.entries(attributes)) {
    const field = `analytics.attributes.${name}`
    if (!/^data-[a-z0-9_.-]+$/.test(name) && !scriptAttributes.includes(name))
      throw new RdxConfigError(
        `${field} is not supported. Use data-* attributes, ${scriptAttributes.join(', ')}.`
      )
    text(content, field, true)
  }
}

export function resolveConfig(input: unknown): ResolvedRdxConfig {
  const config = object(input, 'default export')
  rejectLegacyOptions(config)
  keys(
    config,
    [
      'site',
      'navbar',
      'homepage',
      'docs',
      'theme',
      'seo',
      'analytics',
      'plugins',
    ],
    ''
  )
  validateSite(config.site)
  validateNavbar(config.navbar)
  boolean(config.homepage, 'homepage')
  validateDocs(config.docs)
  if (config.theme !== undefined && !themes.includes(config.theme as string))
    throw new RdxConfigError('theme must be system, dark, or light.')
  validateSeo(config.seo)
  validateAnalytics(config.analytics)

  if (config.plugins !== undefined && !Array.isArray(config.plugins)) {
    throw new RdxConfigError('plugins must be an array of plugin objects.')
  }
  const names = new Set<string>()
  for (const [index, value] of (
    (config.plugins ?? []) as unknown[]
  ).entries()) {
    const plugin = object(
      value,
      `plugins[${index}] (call the plugin factory, e.g. versioning())`
    )
    const name = text(plugin.name, `plugins[${index}].name`)
    if (names.has(name))
      throw new RdxConfigError(`plugin "${name}" is configured more than once.`)
    names.add(name)
    if (plugin.apiVersion !== 1)
      throw new RdxConfigError(`plugin "${name}" must support apiVersion 1.`)
    if (plugin.setup !== undefined && typeof plugin.setup !== 'function')
      throw new RdxConfigError(`plugin "${name}" setup must be a function.`)
    if (plugin.commands !== undefined && !Array.isArray(plugin.commands))
      throw new RdxConfigError(`plugin "${name}" commands must be an array.`)
    if (plugin.snapshot !== undefined && typeof plugin.snapshot !== 'function')
      throw new RdxConfigError(`plugin "${name}" snapshot must be a function.`)
  }

  const typed = config as RDXConfig
  return {
    site: {
      ...typed.site,
      description: typed.site.description ?? '',
      lang: typed.site.lang ?? 'en',
    },
    navbar: typed.navbar ?? {},
    homepage: typed.homepage ?? false,
    docs: {
      ...typed.docs,
      search: typed.docs?.search ?? true,
      toc: typed.docs?.toc ?? true,
    },
    theme: typed.theme ?? 'system',
    seo: typed.seo ?? {},
    ...(typed.analytics && { analytics: typed.analytics }),
    plugins: typed.plugins ?? [],
  }
}

export function defineConfig(config: RDXConfig): RDXConfig {
  resolveConfig(config)
  return config
}

export async function createRdxProject(
  input: unknown,
  {
    rootDir = process.cwd(),
    command = 'runtime',
  }: { rootDir?: string; command?: string } = {}
): Promise<RdxProject> {
  rootDir = path.resolve(/* turbopackIgnore: true */ rootDir)
  const config = resolveConfig(input)
  const docsRoot = resolveProjectPath(
    rootDir,
    'docs',
    'documentation directory'
  )
  const sources: RdxContentSource[] = [
    {
      id: 'current',
      label: 'Current',
      docsDir: 'docs',
      routePrefix: '',
    },
  ]
  const commands: RdxPluginCommand[] = []
  const runtimeFiles = new Set<string>()
  const syntaxGrammars = Object.entries(config.docs.code?.languages ?? {}).map(
    ([name, filename]) => {
      const field = `docs.code.languages.${name}`
      const resolved = boundedProjectPath(rootDir, filename, field)
      let grammar: unknown
      try {
        if (!statSync(/* turbopackIgnore: true */ resolved).isFile())
          throw new Error('Expected a regular file')
        grammar = JSON.parse(
          readFileSync(/* turbopackIgnore: true */ resolved, 'utf8')
        )
      } catch (error) {
        throw new RdxConfigError(
          `${field} could not read "${filename}": ${(error as Error).message}`
        )
      }
      if (
        !record(grammar) ||
        typeof grammar.scopeName !== 'string' ||
        !grammar.scopeName.trim() ||
        !Array.isArray(grammar.patterns)
      )
        throw new RdxConfigError(
          `${field} must contain a TextMate grammar with scopeName and patterns.`
        )
      runtimeFiles.add(
        path.relative(rootDir, resolveProjectPath(rootDir, filename, field))
      )
      runtimeFiles.add(path.relative(rootDir, resolved))
      return {
        ...grammar,
        name,
        scopeName: grammar.scopeName,
        patterns: grammar.patterns,
      }
    }
  )
  let localization: RdxProject['localization']
  let liveRedirect: string | undefined
  const commandNames = new Set([
    'dev',
    'build',
    'start',
    'prepare',
    'check',
    'help',
    'add',
  ])

  for (const plugin of config.plugins) {
    for (const value of plugin.commands ?? []) {
      const entry = object(value, `plugin "${plugin.name}" command`)
      const name = text(entry.name, `plugin "${plugin.name}" command.name`)
      if (!/^[a-z][a-z0-9-]*$/.test(name) || commandNames.has(name)) {
        throw new RdxConfigError(
          `plugin "${plugin.name}" command "${name}" is invalid or already registered.`
        )
      }
      text(entry.description, `command ${name}.description`)
      if (typeof entry.run !== 'function')
        throw new RdxConfigError(`command ${name}.run must be a function.`)
      commandNames.add(name)
      commands.push(value)
    }
  }

  for (const plugin of config.plugins as RdxPlugin[]) {
    let result
    try {
      result = await plugin.setup?.({ rootDir, command, config })
    } catch (error) {
      throw new Error(
        `[${plugin.name}] ${error instanceof Error ? error.message : String(error)}`,
        { cause: error }
      )
    }
    if (result === undefined) continue
    const contribution = object(result, `plugin "${plugin.name}" setup result`)
    if (contribution.localization !== undefined) {
      if (localization)
        throw new RdxConfigError('Only one plugin may declare localization.')
      localization = resolveLocalization(
        contribution.localization,
        config.site.lang,
        rootDir,
        command
      )
    }
    if (contribution.runtimeFiles !== undefined) {
      if (!Array.isArray(contribution.runtimeFiles))
        throw new RdxConfigError(
          `plugin "${plugin.name}" runtimeFiles must be an array.`
        )
      for (const value of contribution.runtimeFiles) {
        const field = `plugin "${plugin.name}" runtimeFiles`
        const filename = text(value, field)
        const resolved = resolveProjectPath(rootDir, filename, field)
        runtimeFiles.add(path.relative(rootDir, resolved))
      }
    }
    if (contribution.liveRedirect !== undefined) {
      if (liveRedirect !== undefined)
        throw new RdxConfigError(
          'Only one plugin may replace the live documentation.'
        )
      liveRedirect = text(
        contribution.liveRedirect,
        `plugin "${plugin.name}" liveRedirect`
      )
    }
    if (contribution.sources === undefined) continue
    if (!Array.isArray(contribution.sources))
      throw new RdxConfigError(
        `plugin "${plugin.name}" sources must be an array.`
      )
    for (const value of contribution.sources) {
      const source = object(value, `plugin "${plugin.name}" content source`)
      if (
        ['basePath', 'fallbackDocsDir', 'fallbackOnly', 'localization'].some(
          (key) => key in source
        )
      )
        throw new RdxConfigError(
          'Content source basePath and fallbackDocsDir are reserved for internal locale views.'
        )
      const id = text(source.id, 'content source id')
      const prefix = text(
        source.routePrefix,
        `content source ${id}.routePrefix`
      )
      text(source.label, `content source ${id}.label`)
      const docsDir = text(source.docsDir, `content source ${id}.docsDir`)
      resolveProjectPath(rootDir, docsDir, `content source ${id}.docsDir`)
      if (
        !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(prefix) ||
        prefix === '.' ||
        prefix === '..'
      ) {
        throw new RdxConfigError(
          `content source ${id}.routePrefix must be a single safe URL segment.`
        )
      }
      if (
        sources.some((other) => other.id === id || other.routePrefix === prefix)
      ) {
        throw new RdxConfigError(
          `duplicate content source id or route prefix: ${id}.`
        )
      }
      // Compare the live directory inventory without tracing a dynamic file glob.
      const liveNames = existsSync(/* turbopackIgnore: true */ docsRoot)
        ? readdirSync(/* turbopackIgnore: true */ docsRoot)
        : []
      if (
        [prefix, `${prefix}.md`, `${prefix}.mdx`].some((name) =>
          liveNames.includes(name)
        )
      ) {
        throw new RdxConfigError(
          `content source ${id} conflicts with live documentation at /docs/${prefix}.`
        )
      }
      if (source.badge !== undefined)
        text(source.badge, `content source ${id}.badge`)
      if (source.redirectTo !== undefined)
        text(source.redirectTo, `content source ${id}.redirectTo`)
      if (
        source.version !== undefined &&
        (typeof source.version !== 'string' ||
          !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9][a-zA-Z0-9.-]*)?$/.test(
            source.version
          ))
      )
        throw new RdxConfigError(
          `content source ${id}.version must be a safe snapshot label.`
        )
      if (source.previousSnapshot !== undefined) {
        const previous = object(
          source.previousSnapshot,
          `content source ${id}.previousSnapshot`
        )
        keys(previous, ['version', 'docsDir'], 'previousSnapshot.')
        if (
          typeof previous.version !== 'string' ||
          !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9][a-zA-Z0-9.-]*)?$/.test(
            previous.version
          )
        )
          throw new RdxConfigError(
            'previousSnapshot.version must be a safe snapshot label.'
          )
        resolveProjectPath(
          rootDir,
          text(previous.docsDir, 'previousSnapshot.docsDir'),
          'previousSnapshot.docsDir'
        )
      }
      sources.push(source as RdxContentSource)
    }
  }
  if (liveRedirect !== undefined) {
    const target = sources.find(
      (entry) => entry.routePrefix && entry.routePrefix === liveRedirect
    )
    if (!target || target.redirectTo !== undefined)
      throw new RdxConfigError(
        `liveRedirect "${liveRedirect}" must reference a published edition.`
      )
    // The live docs stay out of navigation, search and indexes, like aliases.
    sources[0] = { ...sources[0]!, redirectTo: liveRedirect }
  }
  for (const source of sources) {
    if (source.redirectTo === undefined || source.id === 'current') continue
    const target = sources.find(
      (entry) => entry.routePrefix === source.redirectTo
    )
    if (
      !target ||
      target === source ||
      target.redirectTo !== undefined ||
      target.docsDir !== source.docsDir
    )
      throw new RdxConfigError(
        `content source ${source.id}.redirectTo must reference a canonical source with the same docsDir.`
      )
  }
  if (localization)
    localization = hydrateSourceLocalizations(
      rootDir,
      sources,
      localization,
      runtimeFiles
    )
  // Deployed servers read each language's catalog at request time.
  for (const folder of [
    undefined,
    ...(localization?.locales.map((locale) => locale.folder) ?? []),
  ]) {
    const file = path.join(
      /* turbopackIgnore: true */ rootDir,
      labelsFile(folder)
    )
    if (existsSync(/* turbopackIgnore: true */ file))
      runtimeFiles.add(labelsFile(folder))
  }
  return {
    rootDir,
    config,
    sources,
    commands,
    runtimeFiles: [...runtimeFiles],
    labels: readLabels(rootDir),
    ...(syntaxGrammars.length ? { syntaxGrammars } : {}),
    ...(localization ? { localization } : {}),
  }
}
