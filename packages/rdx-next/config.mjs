import { readdir, realpath, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'

import {
  createRdxProject,
  resolveProjectPath,
  getContentSources,
  snapshotDatesFilename,
  builtDocumentDatesFilename,
  createDocumentDateReader,
} from '@lexibase/rdx-core/config'
import { createJiti } from 'jiti'
import {
  collectPageRedirects,
  getDocsHref,
  getDocsIndex,
  getSourceOptions,
} from '@lexibase/rdx-core'

/** Include the project and the real Next.js installation in Turbopack's root. */
export async function getRdxBuildRoot(rootDir) {
  const projectRoot = await realpath(path.resolve(rootDir))
  const require = createRequire(path.join(projectRoot, 'package.json'))
  const nextRoot = path.dirname(
    await realpath(require.resolve('next/package.json'))
  )
  let root = projectRoot
  while (true) {
    const relative = path.relative(root, nextRoot)
    if (
      !path.isAbsolute(relative) &&
      relative !== '..' &&
      !relative.startsWith(`..${path.sep}`)
    )
      return root
    const parent = path.dirname(root)
    if (parent === root || parent === path.parse(parent).root)
      throw new Error(
        'RDX could not determine a bounded build root. Install Next.js inside the project or its workspace.'
      )
    root = parent
  }
}

// These files are enumerated by Next's configuration loader, not by a server
// bundle. The core's dynamic readers deliberately leave tracing to this adapter.
async function contentFiles(directory) {
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
  const files = await Promise.all(
    entries.map(async (entry) => {
      const filename = path.join(directory, entry.name)
      if (entry.isDirectory()) return contentFiles(filename)
      return entry.isFile() &&
        (/\.mdx?$/.test(entry.name) || entry.name === snapshotDatesFilename)
        ? [filename]
        : []
    })
  )
  return files.flat()
}

// outputFileTracingIncludes takes globs. Escape configured names so a literal
// bracket, wildcard or parenthesis cannot silently widen the deployment trace.
function literalPattern(filename) {
  return filename
    .split(path.sep)
    .join('/')
    .replace(/([*?[\]{}()!+@])/g, '\\$1')
}

/** Next.js tracing and historical route redirects, independent of plugin names. */
export async function getRdxTracingConfig({
  rootDir,
  appDir = rootDir,
  pageRoutes,
  captureDocumentDates = false,
}) {
  rootDir = path.resolve(rootDir)
  appDir = path.resolve(appDir)
  const jiti = createJiti(import.meta.url, {
    moduleCache: false,
    fsCache: false,
    jsx: { runtime: 'automatic' },
  })
  const input = await jiti.import(path.join(rootDir, 'rdx.config.ts'), {
    default: true,
  })
  const project = await createRdxProject(input, { rootDir })
  const sources = getContentSources(project)
  const content = await Promise.all(
    sources
      .filter((source) => source.redirectTo === undefined)
      .map(async (source) => ({
        versioned: source.version !== undefined,
        files: await contentFiles(
          resolveProjectPath(rootDir, source.docsDir, 'content source docsDir')
        ),
      }))
  )
  const files = content.flatMap((entry) => entry.files)
  if (captureDocumentDates) {
    const dateFor = createDocumentDateReader(rootDir)
    const dates = Object.create(null)
    const liveFiles = new Set(
      content
        .filter(({ versioned }) => !versioned)
        .flatMap((entry) => entry.files)
    )
    for (const filename of liveFiles) {
      if (!/\.mdx?$/.test(filename)) continue
      const date = dateFor(filename)
      if (date)
        dates[path.relative(rootDir, filename).split(path.sep).join('/')] = date
    }
    const filename = path.join(appDir, builtDocumentDatesFilename)
    await writeFile(filename, JSON.stringify(dates) + '\n')
    files.push(filename)
  }
  for (const filename of project.runtimeFiles) {
    const resolved = resolveProjectPath(
      rootDir,
      filename,
      'plugin runtimeFiles'
    )
    if (!(await stat(resolved)).isFile())
      throw new Error(`Plugin runtimeFiles must name a file: ${filename}`)
    files.push(resolved)
  }
  const aliases = collectPageRedirects(
    sources.map((source) => {
      const root = getDocsHref(project, source)
      const pages =
        source.redirectTo === undefined
          ? getDocsIndex(getSourceOptions(project, source)).flatMap(
              ({ pages }) => pages
            )
          : []
      return (
        pageRoutes?.(source, pages) ?? {
          source,
          root,
          pages: pages.map((page) => ({
            page,
            hrefs: [getDocsHref(project, source, page.slug)],
          })),
        }
      )
    })
  )
  const bases = [
    '/docs',
    ...(project.localization?.locales.map((locale) => `/${locale.path}/docs`) ??
      []),
  ]
  const redirects = project.sources
    .filter((source) => source.redirectTo !== undefined && source.routePrefix)
    .flatMap((source) =>
      bases.map((base) => ({
        source: `${base}/${source.routePrefix}/:path*`,
        destination: `${base}/${source.redirectTo}/:path*`,
        permanent: true,
      }))
    )
  const live = project.sources.find((source) => !source.routePrefix)
  if (live?.redirectTo !== undefined) {
    // Everything below /docs except the editions and the built-in index.
    const reserved = [
      ...project.sources
        .filter((source) => source.routePrefix)
        .map((source) => source.routePrefix),
      'llms.txt',
    ]
      .map((segment) => segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|')
    for (const base of bases)
      redirects.push(
        // Temporary: the current published edition changes with each release.
        {
          source: base,
          destination: `${base}/${live.redirectTo}`,
          permanent: false,
        },
        {
          source: `${base}/:path((?!(?:${reserved})(?:/|$)).+)`,
          destination: `${base}/${live.redirectTo}/:path`,
          permanent: false,
        }
      )
  }
  if (project.localization) {
    const primary = project.localization.locales.find(
      (locale) => locale.code === project.localization.defaultLocale
    )
    redirects.push({
      source: '/docs/:path*',
      destination: `/${primary.path}/docs/:path*`,
      permanent: true,
    })
  }
  return {
    ...(project.config.site.basePath
      ? { basePath: project.config.site.basePath }
      : {}),
    ...(aliases.length || redirects.length
      ? { redirects: async () => [...aliases, ...redirects] }
      : {}),
    outputFileTracingIncludes: {
      '/*': [
        ...new Set(
          files.map((file) => literalPattern(path.relative(appDir, file)))
        ),
      ].sort(),
    },
  }
}
