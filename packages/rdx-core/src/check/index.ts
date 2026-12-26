import fs from 'node:fs'
import path from 'node:path'
import remarkGfm from 'remark-gfm'
import { checkFrontmatter } from './frontmatter'
import { checkLabels } from './labels'
import remarkMdx from 'remark-mdx'
import remarkParse from 'remark-parse'
import { unified } from 'unified'
import type {
  RdxContentSource,
  RdxDocPage,
  RdxProject,
} from '@lexibase/rdx-types'
import { getDocsIndex, getDocument } from '../content/index'
import { getTranslationStatus } from '../content/translation-status'
import {
  collectPageRedirects,
  type PageRedirectSource,
} from '../content/page-redirects'
import { parseStaticDocument } from '../content/static-source'
import { changelogPluginName, readChangelog } from '../config/changelog'
import {
  createDocumentLinkResolver,
  readDocumentLinkField,
  RdxDocumentLinkError,
} from '../content/document-links'
import { getSourceOptions } from '../project/index'
import { getContentSources, isFallbackPage } from '../project/localization'
import { getHeadingIds } from '../mdx/heading-text'
import { remarkDocumentationComponents } from '../mdx/markdown-components'
import {
  findMdxIssues,
  remarkStaticValues,
  type MdxIssue,
} from '../mdx/static-values'
import { closestMatch } from './suggestions'

type Position = { start: { line: number; column: number } }
type Node = {
  type: string
  name?: string
  value?: string
  url?: string
  identifier?: string
  children?: Node[]
  position?: Position
  attributes?: { name?: string; value?: unknown }[]
}
type Reference = {
  href: string
  image: boolean
  position?: Position
  field?: string
}
type Parsed = {
  anchors: Set<string>
  references: Reference[]
  dynamicIds: boolean
  issues: MdxIssue[]
}
type Document = {
  page: RdxDocPage
  sourcePath: string
  source: RdxContentSource
  href: string
  parsed?: Parsed
  lineOffset: number
}
type RouteTarget =
  Document | { sourcePath: string; parsed?: Omit<Parsed, 'issues'> }

export type DocumentationDiagnostic = {
  file: string
  line: number
  column: number
  code:
    | 'page'
    | 'anchor'
    | 'asset'
    | 'syntax'
    | 'component'
    | 'code'
    | 'frontmatter'
  message: string
  suggestion?: string
}
type DocumentationWarning = Omit<DocumentationDiagnostic, 'code'> & {
  code:
    | 'unlinked'
    | 'redirected-link'
    | 'labels'
    | 'outdated-translation'
    | 'code'
    | 'frontmatter'
}
export type DocumentationCheck = {
  checkedPages: number
  diagnostics: DocumentationDiagnostic[]
  warnings?: DocumentationWarning[]
}

/** Host adapters can describe aliases without changing the project's authoring API. */
export type DocumentationCheckOptions = {
  /** English interface texts, used to find stale keys in `_labels.json`. */
  interfaceTexts?: readonly string[]
  /** Component names available to an edition, or to release notes when omitted. */
  components?: (source?: RdxContentSource) => ReadonlySet<string>
  documentRoutes?: (
    source: RdxContentSource,
    page: RdxDocPage,
    pages: readonly RdxDocPage[]
  ) => string[]
  sourceRoute?: (source: RdxContentSource) => string
  redirects?: Readonly<Record<string, string>>
}

const parser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMdx)
  .use(remarkDocumentationComponents)
  .use(remarkStaticValues)
const markdownParser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkDocumentationComponents)
const sourceRoute = (source: RdxContentSource) =>
  [source.basePath ?? '/docs', source.routePrefix].filter(Boolean).join('/')
const documentRoute = (source: RdxContentSource, page: RdxDocPage) =>
  `${sourceRoute(source)}/${page.slug.split('/').map(encodeURIComponent).join('/')}`
const identifier = (value: string) =>
  value.trim().replace(/\s+/g, ' ').toLowerCase()

function walk(node: Node, visit: (node: Node) => void) {
  visit(node)
  for (const child of node.children ?? []) walk(child, visit)
}

function parse(
  content: string,
  markdown: boolean,
  components: ReadonlySet<string> | undefined,
  duplicateAnchor: (id: string, position?: Position) => void
): Parsed {
  const processor = markdown ? markdownParser : parser
  const tree = processor.runSync(processor.parse(content), {
    value: content,
  }) as Node
  const anchors = new Set<string>()
  const references: Reference[] = []
  const definitions = new Map<string, string>()
  const headingIds = getHeadingIds(tree)
  let dynamicIds = false
  walk(tree, (node) => {
    if (
      node.type === 'definition' &&
      node.identifier &&
      node.url &&
      !definitions.has(identifier(node.identifier))
    )
      definitions.set(identifier(node.identifier), node.url)
  })
  walk(tree, (node) => {
    const nodeAnchors = new Set<string>()
    const headingId = headingIds.get(node)
    if (headingId !== undefined) nodeAnchors.add(headingId)
    for (const attribute of node.attributes ?? []) {
      if (
        typeof attribute.value === 'string' &&
        (attribute.name === 'id' ||
          (node.name === 'a' && attribute.name === 'name'))
      )
        nodeAnchors.add(attribute.value)
    }
    for (const id of nodeAnchors) {
      if (anchors.has(id)) duplicateAnchor(id, node.position)
      anchors.add(id)
    }
    if (node.type === 'link' || node.type === 'image') {
      if (typeof node.url === 'string')
        references.push({
          href: node.url,
          image: node.type === 'image',
          position: node.position,
        })
    }
    if (
      (node.type === 'linkReference' || node.type === 'imageReference') &&
      node.identifier
    ) {
      const href = definitions.get(identifier(node.identifier))
      if (href)
        references.push({
          href,
          image: node.type === 'imageReference',
          position: node.position,
        })
    }
    if (!node.type.startsWith('mdxJsx')) return
    for (const attribute of node.attributes ?? []) {
      if (
        attribute.name === 'id' ||
        (node.name === 'a' && attribute.name === 'name')
      ) {
        if (attribute.value && typeof attribute.value !== 'string')
          dynamicIds = true
      }
      if (
        ((node.name === 'a' && attribute.name === 'href') ||
          (node.name === 'img' && attribute.name === 'src')) &&
        typeof attribute.value === 'string'
      ) {
        references.push({
          href: attribute.value,
          image: node.name === 'img',
          position: node.position,
        })
      }
    }
  })
  return {
    anchors,
    references,
    dynamicIds,
    issues: findMdxIssues(tree, components),
  }
}

/** Read static MDX only. Never build Next, evaluate document JS or request URLs. */
export function checkDocumentation(
  project: RdxProject,
  options: DocumentationCheckOptions = {}
): DocumentationCheck {
  const diagnostics: DocumentationDiagnostic[] = []
  const warnings: DocumentationWarning[] = []
  const documents: Document[] = []
  const entryPages = new Set<Document>()
  const referencedPages = new Set<Document>()
  const routes = new Map<string, RouteTarget>()
  const coreRoutes = new Map<string, RouteTarget>()
  const roots = new Set<string>([
    '/robots.txt',
    '/sitemap.xml',
    '/llms.txt',
    '/docs/llms.txt',
  ])
  for (const locale of project.localization?.locales ?? []) {
    roots.add(`/${locale.path}/docs/llms.txt`)
    if (project.config.homepage) roots.add(`/${locale.path}`)
  }
  const prefixes: [string, string][] = []
  const redirects = new Map(Object.entries(options.redirects ?? {}))
  const pageRedirects = new Set<string>()
  const failed = new Set<string>()
  const redirectSources: PageRedirectSource[] = []
  const origin = project.config.site.url
    ? new URL(project.config.site.url).origin
    : 'https://rdx.invalid'
  const key = (href: string) =>
    decodeURIComponent(new URL(href, origin).pathname).replace(/\/$/, '') || '/'
  const rootFor = options.sourceRoute ?? sourceRoute
  const relativeFile = (file: string) =>
    path.relative(project.rootDir, file).split(path.sep).join('/') || '.'
  function syntax(error: unknown, file: string, offset = 0) {
    const value = error as {
      message?: string
      line?: number
      column?: number
      mark?: { line: number; column: number }
    }
    diagnostics.push({
      file: relativeFile(file),
      line: value.mark ? value.mark.line + 1 : (value.line ?? 1) + offset,
      column: value.column ?? (value.mark ? value.mark.column + 1 : 1),
      code: 'syntax',
      message: value.message ?? String(error),
    })
  }
  function parseDocument(
    content: string,
    file: string,
    offset: number,
    source?: RdxContentSource
  ) {
    const location = (position?: Position) => ({
      file: relativeFile(file),
      line: (position?.start.line ?? 1) + offset,
      column: position?.start.column ?? 1,
    })
    const components = options.components?.(source)
    const parsed = parse(
      content,
      file.endsWith('.md'),
      components,
      (id, position) => {
        diagnostics.push({
          ...location(position),
          code: 'anchor',
          message: `Duplicate section ID "${id}". Use a unique ID for each destination on this page.`,
        })
      }
    )
    for (const { kind, name, message, position } of parsed.issues) {
      const suggestion =
        name && components && closestMatch(name, components, (entry) => entry)
      const entry = { ...location(position), message }
      // Published editions are frozen, and the page opens without this code.
      if (kind === 'code' && source?.version !== undefined)
        warnings.push({ ...entry, code: kind })
      else
        diagnostics.push({
          ...entry,
          code: kind,
          ...(suggestion ? { suggestion } : {}),
        })
    }
    return parsed
  }
  const publicRoot = path.resolve(project.rootDir, 'public')
  const publicDirectories = new Map<string, Set<string>>()
  function findPublicFile(pathname: string) {
    if (pathname.includes('\\') || pathname.includes('\0'))
      throw new Error('Use a valid URL with forward slashes.')
    const asset = path.resolve(publicRoot, `.${pathname}`)
    const relative = path.relative(publicRoot, asset)
    if (
      relative === '..' ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    )
      throw new Error('The destination escapes public/.')
    try {
      const segments = []
      let directory = publicRoot
      for (const segment of relative.split(path.sep)) {
        let entries = publicDirectories.get(directory)
        if (!entries) {
          entries = new Set(fs.readdirSync(directory))
          publicDirectories.set(directory, entries)
        }
        let name = segment
        if (!entries.has(segment)) {
          const folded = segment.toLowerCase()
          const matches = [...entries].filter(
            (entry) => entry.toLowerCase() === folded
          )
          if (matches.length !== 1) return
          name = matches[0]!
        }
        segments.push(name)
        directory = path.join(directory, name)
      }
      if (fs.statSync(directory).isFile())
        return {
          correctedPath:
            segments.join(path.sep) === relative
              ? undefined
              : `/${segments.map(encodeURIComponent).join('/')}`,
        }
    } catch {
      /* Missing assets are reported below. */
    }
  }
  const caseMismatch =
    'The path must match the capitalization on disk in public/.'
  const logo = project.config.navbar.logo
  if (typeof logo === 'string') {
    let suggestion: string | undefined
    try {
      const url = new URL(logo, origin)
      const pathname = decodeURIComponent(url.pathname)
      const asset = findPublicFile(pathname)
      if (!asset)
        throw new Error(`Local file "${pathname}" does not exist in public/.`)
      if (asset.correctedPath) {
        suggestion = `${asset.correctedPath}${url.search}${url.hash}`
        throw new Error(caseMismatch)
      }
    } catch (error) {
      diagnostics.push({
        file: 'rdx.config.ts',
        line: 1,
        column: 1,
        code: 'asset',
        message: `navbar.logo "${logo}": ${error instanceof Error ? error.message : String(error)}`,
        ...(suggestion ? { suggestion } : {}),
      })
    }
  }
  const sources = getContentSources(
    project.locale ? { ...project, locale: undefined } : project
  )
  if (project.localization) {
    const primary = project.localization.locales.find(
      (locale) => locale.code === project.localization!.defaultLocale
    )!
    prefixes.push(['/docs', `/${primary.path}/docs`])
  }
  for (const source of sources) {
    if (source.redirectTo !== undefined) {
      redirectSources.push({ source, root: rootFor(source), pages: [] })
      const destination = sources.find(
        (entry) =>
          entry.routePrefix === source.redirectTo &&
          entry.basePath === source.basePath
      )!
      prefixes.push([key(rootFor(source)), key(rootFor(destination))])
      continue
    }
    let pages: RdxDocPage[]
    try {
      if (source.fallbackDocsDir) {
        const primaryPages = new Set(
          getDocsIndex(
            { docsDir: path.resolve(project.rootDir, source.fallbackDocsDir) },
            (error, file) => syntax(error, file)
          ).flatMap((category) => category.pages.map((page) => page.slug))
        )
        for (const category of getDocsIndex(
          { docsDir: path.resolve(project.rootDir, source.docsDir) },
          (error, file) => syntax(error, file)
        ))
          for (const page of category.pages) {
            if (!primaryPages.has(page.slug)) {
              diagnostics.push({
                file: relativeFile(page.sourcePath),
                line: 1,
                column: 1,
                code: 'page',
                message:
                  'Translation has no primary-language counterpart with the same relative document path (without the extension).',
              })
              continue
            }
            // Published editions are frozen; only the live translation can catch up.
            if (source.id !== 'current' || source.fallbackOnly) continue
            const translation = getDocument(page.slug, {
              docsDir: path.resolve(project.rootDir, source.docsDir),
            })
            const status =
              translation &&
              getTranslationStatus(
                translation,
                path.resolve(project.rootDir, source.fallbackDocsDir)
              )
            if (status?.state === 'outdated')
              warnings.push({
                file: relativeFile(page.sourcePath),
                line: 1,
                column: 1,
                code: 'outdated-translation',
                message: `${relativeFile(status.sourcePath)} changed after this translation. Update the translation, then run "rdx i18n mark ${relativeFile(page.sourcePath)}".`,
              })
          }
      }
      pages = getDocsIndex(getSourceOptions(project, source), (error, file) => {
        syntax(error, file)
        failed.add(file)
      }).flatMap((category) => category.pages)
    } catch (error) {
      syntax(error, getSourceOptions(project, source).docsDir)
      continue
    }
    roots.add(key(rootFor(source)))
    if (source.routePrefix) roots.add(key(`${rootFor(source)}/llms.txt`))
    const redirectSource: PageRedirectSource = {
      source,
      root: rootFor(source),
      pages: [],
    }
    redirectSources.push(redirectSource)
    if (project.config.docs.search) {
      roots.add(`/rdx-search/${source.routePrefix || '_'}`)
      for (const locale of project.localization?.locales ?? [])
        if (source.basePath === `/${locale.path}/docs`)
          roots.add(`/${locale.path}/rdx-search/${source.routePrefix || '_'}`)
    }
    for (const page of pages) {
      const hrefs = options.documentRoutes?.(source, page, pages) ?? [
        documentRoute(source, page),
      ]
      redirectSource.pages.push({ page, hrefs })
      const document: Document = {
        sourcePath: page.sourcePath,
        page,
        source,
        href: hrefs[0]!,
        lineOffset: 0,
      }
      documents.push(document)
      if (!isFallbackPage(project, source, page.sourcePath))
        roots.add(key(`/rdx-markdown${document.href}.md`))
      for (const href of hrefs) routes.set(key(href), document)
      coreRoutes.set(key(documentRoute(source, page)), document)
      if (page === pages[0]) {
        entryPages.add(document)
        routes.set(key(rootFor(source)), document)
        if (source === project.sources[0]) routes.set('/docs', document)
      }
    }
  }
  for (const redirect of collectPageRedirects(redirectSources, syntax)) {
    const former = key(redirect.source)
    pageRedirects.add(former)
    redirects.set(former, redirect.destination)
  }
  if (project.config.homepage) roots.add('/')
  else redirects.set('/', '/docs')
  const changelog = project.config.plugins.some(
    ({ name }) => name === changelogPluginName
  )
  const releases = changelog ? readChangelog(project.rootDir, syntax) : []
  const changelogAnchors = new Set<string>()
  let changelogHasUnknownAnchors = false
  const releaseChecks = releases.flatMap((release) => {
    roots.add(`/rdx-markdown/changelog/${release.version}.md`)
    changelogAnchors.add(`v${release.version}`)
    try {
      const parsed = parseDocument(
        release.content,
        release.sourcePath,
        release.lineOffset
      )
      for (const anchor of parsed.anchors) changelogAnchors.add(anchor)
      changelogHasUnknownAnchors ||= parsed.dynamicIds
      return [{ release, parsed }]
    } catch (error) {
      changelogHasUnknownAnchors = true
      syntax(error, release.sourcePath, release.lineOffset)
      return []
    }
  })
  if (changelog) {
    routes.set('/changelog', {
      sourcePath: path.join(project.rootDir, 'changelog'),
      parsed: {
        anchors: changelogAnchors,
        references: [],
        dynamicIds: changelogHasUnknownAnchors,
      },
    })
    roots.add('/changelog/rss.xml')
  }
  for (const document of documents) {
    if (failed.has(document.page.sourcePath)) continue
    try {
      const raw = fs.readFileSync(document.page.sourcePath, 'utf8')
      const { content, data } = parseStaticDocument(raw)
      // Published editions are frozen, and RDX reads their fields as before.
      if (document.source.version === undefined)
        for (const { level, ...issue } of checkFrontmatter(data, raw)) {
          const entry = {
            file: relativeFile(document.page.sourcePath),
            column: 1,
            code: 'frontmatter' as const,
            ...issue,
          }
          if (level === 'error') diagnostics.push(entry)
          else warnings.push(entry)
        }
      document.lineOffset = (
        raw.slice(0, raw.length - content.length).match(/\n/g) ?? []
      ).length
      document.parsed = parseDocument(
        content,
        document.page.sourcePath,
        document.lineOffset,
        document.source
      )
      for (const field of ['related', 'prerequisites'] as const) {
        try {
          document.parsed.references.push(
            ...readDocumentLinkField(data[field], field).map((href, index) => ({
              href,
              image: false,
              field: `${field}[${index}]`,
            }))
          )
        } catch (error) {
          syntax(error, document.page.sourcePath)
        }
      }
    } catch (error) {
      syntax(error, document.page.sourcePath, document.lineOffset)
    }
  }
  function redirectRoute(pathname: string) {
    const seen = new Set<string>()
    let throughPageRedirect = false
    while (!seen.has(pathname)) {
      seen.add(pathname)
      const exact = redirects.get(pathname)
      throughPageRedirect ||= pageRedirects.has(pathname)
      const prefix = prefixes.find(
        ([from]) => pathname === from || pathname.startsWith(`${from}/`)
      )
      const next = exact
        ? key(exact)
        : prefix
          ? prefix[1] + pathname.slice(prefix[0].length)
          : pathname
      if (next === pathname) return { pathname, throughPageRedirect }
      pathname = next
    }
    throw new Error('The destination contains a redirect loop.')
  }
  function matchesFragment(document: Document, hash: string) {
    return (
      !hash || document.parsed?.anchors.has(decodeURIComponent(hash.slice(1)))
    )
  }
  function suggestFileLink(
    url: URL,
    href: string,
    sourcePath: string,
    source: RdxContentSource,
    resolve: ReturnType<typeof createDocumentLinkResolver>
  ) {
    const filename = decodeURIComponent(href.split(/[?#]/, 1)[0]!)
    const target = closestMatch(
      path.posix.parse(filename).name,
      documents.filter(
        (document) => document.source === source && document.parsed
      ),
      (document) => path.parse(document.sourcePath).name
    )
    if (!target || !matchesFragment(target, url.hash)) return
    const destination = isFallbackPage(project, source, target.sourcePath)
      ? path.join(
          getSourceOptions(project, source).docsDir,
          target.page.slug + path.extname(target.sourcePath)
        )
      : target.sourcePath
    const relative = path
      .relative(path.dirname(sourcePath), destination)
      .split(path.sep)
      .map(encodeURIComponent)
      .join('/')
    const candidate = `${relative.startsWith('../') ? '' : './'}${relative}${url.search}${url.hash}`
    try {
      if (coreRoutes.get(key(resolve(candidate))) === target) return candidate
    } catch (error) {
      if (!(error instanceof RdxDocumentLinkError)) throw error
    }
  }
  function checkReferences(
    references: Reference[],
    sourcePath: string,
    href: string,
    lineOffset: number,
    resolve: ReturnType<typeof createDocumentLinkResolver>,
    contentSource?: RdxContentSource
  ) {
    for (const reference of references) {
      const location = {
        file: relativeFile(sourcePath),
        line:
          (reference.position?.start.line ?? 1) +
          (reference.field ? 0 : lineOffset),
        column: reference.position?.start.column ?? 1,
      }
      const label = `${reference.field ? `${reference.field} ` : ''}"${reference.href}"`
      let code: DocumentationDiagnostic['code'] = reference.image
        ? 'asset'
        : 'page'
      let suggestion: string | undefined
      try {
        const url = new URL(reference.href, `${origin}${href}`)
        if (!['http:', 'https:'].includes(url.protocol)) continue
        if (url.origin !== origin) continue
        // Absolute links are local only when a real public domain was configured.
        if (
          !project.config.site.url &&
          /^(?:[a-z][\w+.-]*:|\/\/)/i.test(reference.href)
        )
          continue
        let target: RouteTarget | undefined
        let pathname: string
        let throughPageRedirect = false
        const explicitDocument =
          !reference.image &&
          !/^(?:[a-z][\w+.-]*:|\/|#|\?)/i.test(reference.href) &&
          /\.mdx?(?:[?#]|$)/.test(decodeURIComponent(reference.href))
        if (explicitDocument) {
          let resolved: string
          try {
            resolved = resolve(reference.href)
          } catch (error) {
            if (
              error instanceof RdxDocumentLinkError &&
              error.missing &&
              contentSource
            )
              suggestion = suggestFileLink(
                url,
                reference.href,
                sourcePath,
                contentSource,
                resolve
              )
            throw error
          }
          pathname = key(resolved)
          target = coreRoutes.get(pathname)
        } else {
          pathname = key(url.href)
          const basePath = project.config.site.basePath
          if (
            basePath &&
            /^(?:https?:|\/\/)/i.test(reference.href) &&
            (pathname === basePath || pathname.startsWith(`${basePath}/`))
          )
            pathname = pathname.slice(basePath.length) || '/'
          const redirected = redirectRoute(pathname)
          pathname = redirected.pathname
          throughPageRedirect = redirected.throughPageRedirect
          if (!reference.image) target = routes.get(pathname)
        }
        if (target) {
          if (url.hash) {
            code = 'anchor'
            const anchor = decodeURIComponent(url.hash.slice(1))
            if (
              target.parsed &&
              !target.parsed.dynamicIds &&
              !target.parsed.anchors.has(anchor)
            ) {
              const match = closestMatch(
                anchor,
                target.parsed.anchors,
                (id) => id
              )
              if (match)
                suggestion = `${reference.href.split('#', 1)[0]}#${encodeURIComponent(match)}`
              throw new Error(
                `Section "#${anchor}" does not exist in ${relativeFile(target.sourcePath)}.`
              )
            }
          }
          if ('page' in target) {
            if (target.sourcePath !== sourcePath) referencedPages.add(target)
            if (throughPageRedirect) {
              const absolute = /^(?:https?:|\/\/)/i.test(reference.href)
              const destination = `${absolute ? origin + (project.config.site.basePath ?? '') : ''}${target.href}${url.search}${url.hash}`
              warnings.push({
                ...location,
                code: 'redirected-link',
                message: `${label} redirects to "${destination}".`,
                suggestion: destination,
              })
            }
          }
          continue
        }
        if (!reference.image && roots.has(pathname)) continue
        code =
          reference.image || !/^\/(?:[^/]+\/)?docs(?:\/|$)/.test(pathname)
            ? 'asset'
            : 'page'
        const asset = findPublicFile(pathname)
        if (asset?.correctedPath) {
          code = 'asset'
          const absolute = /^(?:https?:|\/\/)/i.test(reference.href)
          const basePath = project.config.site.basePath
          const prefix =
            absolute && basePath && url.pathname.startsWith(`${basePath}/`)
              ? basePath
              : ''
          suggestion = `${absolute ? url.origin : ''}${prefix}${asset.correctedPath}${url.search}${url.hash}`
          throw new Error(caseMismatch)
        }
        if (!asset) {
          if (code === 'page') {
            const edition = redirectSources
              .filter(({ root }) => pathname.startsWith(`${key(root)}/`))
              .sort((a, b) => b.root.length - a.root.length)[0]
            const match =
              edition &&
              closestMatch(
                path.posix.basename(pathname),
                documents.filter(
                  (document) =>
                    document.source === edition.source &&
                    document.parsed &&
                    path.posix.dirname(key(document.href)) ===
                      path.posix.dirname(pathname)
                ),
                (document) => path.posix.basename(key(document.href))
              )
            if (
              match &&
              routes.get(key(match.href)) === match &&
              (!url.hash ||
                match.parsed?.anchors.has(
                  decodeURIComponent(url.hash.slice(1))
                ))
            ) {
              const absolute = /^(?:https?:|\/\/)/i.test(reference.href)
              suggestion = `${absolute ? origin + (project.config.site.basePath ?? '') : ''}${match.href}${url.search}${url.hash}`
            }
          }
          throw new Error(
            code === 'page'
              ? `Documentation page "${pathname}" does not exist.`
              : `Local file "${pathname}" does not exist in public/.`
          )
        }
      } catch (error) {
        const value =
          error instanceof RdxDocumentLinkError
            ? error.reason
            : error instanceof Error
              ? error.message
              : String(error)
        diagnostics.push({
          ...location,
          code,
          message: `${label}: ${value}`,
          ...(suggestion ? { suggestion } : {}),
        })
      }
    }
  }
  for (const document of documents) {
    if (!document.parsed) continue
    const contentSource = isFallbackPage(
      project,
      document.source,
      document.page.sourcePath
    )
      ? sources.find(
          (source) =>
            source.id === document.source.id &&
            source.docsDir === document.source.fallbackDocsDir &&
            !source.fallbackDocsDir
        )!
      : document.source
    checkReferences(
      document.parsed.references,
      document.page.sourcePath,
      contentSource === document.source
        ? document.href
        : documentRoute(contentSource, document.page),
      document.lineOffset,
      createDocumentLinkResolver({
        sourceRoot: getSourceOptions(project, contentSource).docsDir,
        sourcePath: document.page.sourcePath,
        routePrefix: contentSource.routePrefix,
        basePath: contentSource.basePath,
        virtualPaths: !!contentSource.fallbackDocsDir,
        documents: documents
          .filter((entry) => entry.source === contentSource)
          .map((entry) => entry.page),
      }),
      contentSource
    )
  }
  for (const { release, parsed } of releaseChecks) {
    checkReferences(
      [
        ...release.links.map(({ href }, index) => ({
          href,
          image: false,
          field: `links[${index}].href`,
        })),
        ...parsed.references,
      ],
      release.sourcePath,
      '/changelog',
      release.lineOffset,
      createDocumentLinkResolver({
        sourceRoot: project.rootDir,
        sourcePath: release.sourcePath,
        documents: [],
      })
    )
  }
  diagnostics.sort(
    (a, b) =>
      a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column
  )
  const unique = [
    ...new Map(
      diagnostics.map((diagnostic) => [JSON.stringify(diagnostic), diagnostic])
    ).values(),
  ]
  const unlinked = documents
    .filter(
      (document) =>
        document.parsed &&
        document.source.badge !== 'Archived' &&
        !entryPages.has(document) &&
        !referencedPages.has(document) &&
        !isFallbackPage(project, document.source, document.page.sourcePath)
    )
    .map(({ page, href }) => ({
      file: relativeFile(page.sourcePath),
      line: 1,
      column: 1,
      code: 'unlinked' as const,
      message: `No inbound content links to ${href}. Link to this page from a relevant document or release note.`,
    }))
  const uniqueWarnings = [
    ...new Map(
      [
        ...warnings,
        ...unlinked,
        ...checkLabels(project, options.interfaceTexts),
      ].map((warning) => [JSON.stringify(warning), warning])
    ).values(),
  ].sort(
    (a, b) =>
      a.file.localeCompare(b.file) ||
      a.line - b.line ||
      a.column - b.column ||
      a.message.localeCompare(b.message)
  )
  return {
    checkedPages:
      new Set(documents.map((document) => document.page.sourcePath)).size +
      releases.length,
    diagnostics: unique,
    ...(uniqueWarnings.length ? { warnings: uniqueWarnings } : {}),
  }
}

export function formatDocumentationCheck(
  report: DocumentationCheck,
  exceededWarningLimit?: number,
  knownWarningCount?: number
): string {
  const suggestion = (entry: { suggestion?: string }) =>
    entry.suggestion
      ? [`  Did you mean ${JSON.stringify(entry.suggestion)}?`]
      : []
  const lines = report.diagnostics.flatMap((entry) => [
    `${entry.file}:${entry.line}:${entry.column} [${entry.code}] ${entry.message}`,
    ...suggestion(entry),
  ])
  for (const warning of report.warnings ?? [])
    lines.push(
      `${warning.file}:${warning.line}:${warning.column} [warning: ${warning.code}] ${warning.message}`,
      ...suggestion(warning)
    )
  const displayedWarningCount = report.warnings?.length ?? 0
  const warningCount = displayedWarningCount + (knownWarningCount ?? 0)
  if (exceededWarningLimit !== undefined)
    lines.push(`Warning limit exceeded (maximum ${exceededWarningLimit}).`)
  const baselineExceeded =
    knownWarningCount !== undefined && displayedWarningCount > 0
  if (knownWarningCount !== undefined)
    lines.push(
      `Warning baseline: ${knownWarningCount} known, ${displayedWarningCount} new.`
    )
  const failed =
    report.diagnostics.length > 0 ||
    exceededWarningLimit !== undefined ||
    baselineExceeded
  lines.push(
    `RDX check ${failed ? 'failed' : 'passed'}: ${report.checkedPages} ${report.checkedPages === 1 ? 'page' : 'pages'} checked, ${report.diagnostics.length} ${report.diagnostics.length === 1 ? 'problem' : 'problems'}${warningCount ? `, ${warningCount} ${warningCount === 1 ? 'warning' : 'warnings'}` : ''}.`
  )
  return lines.join('\n')
}

export { catalogFolders, checkLabels, collectCategoryNames } from './labels'
