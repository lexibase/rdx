import { lstat, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { changelogPluginName } from '@lexibase/rdx-core/config'
import { editionComponents } from './mdx-components.mjs'

const changelogFiles = ['changelog/page.tsx', 'changelog/rss.xml/route.ts']
const defaultFiles = [
  'layout.tsx',
  'page.tsx',
  'not-found.tsx',
  'docs/(rdx-live)/[[...slug]]/page.tsx',
]
const generated = [
  ...defaultFiles.map((file) => `app/(rdx-default)/${file}`),
  ...changelogFiles.map((file) => `app/(rdx-default)/${file}`),
  'app/(rdx-default)/[...notFound]/page.tsx',
  'app/(rdx-locales)/[locale]/layout.tsx',
  'app/(rdx-locales)/[locale]/page.tsx',
  'app/(rdx-locales)/[locale]/not-found.tsx',
  'app/(rdx-locales)/[locale]/docs/(rdx-live)/layout.tsx',
  'app/(rdx-locales)/[locale]/docs/(rdx-live)/[[...slug]]/page.tsx',
  'app/(rdx-locales)/[locale]/rdx-search/[source]/route.ts',
  'app/(rdx-locales)/[locale]/docs/llms.txt/route.ts',
]

const liveDocsLayout = 'app/docs/(rdx-live)/layout.tsx'
// Each edition owns a layout, which Next.js keeps between its pages.
const editionRoots = [
  'app/docs/(rdx-editions)',
  'app/(rdx-locales)/[locale]/docs/(rdx-editions)',
]
// Older runtimes had one route for every edition; it would conflict with these.
const retired = [
  'app/docs/[[...slug]]',
  'app/(rdx-default)/docs/[[...slug]]',
  'app/(rdx-locales)/[locale]/docs/[[...slug]]',
]

/** Routes of an edition without a language in the URL. */
function docsRoutes(provider, edition, components) {
  const id = JSON.stringify(edition)
  return {
    layout: `import { DocsLayout } from '${provider}'
import { getProject } from '../../../../rdx-project'
export default async function Layout({ children }: { children: React.ReactNode }) {
  return <DocsLayout project={await getProject()} edition=${id}>{children}</DocsLayout>
}
`,
    page: `import { DocsPage, getDocsRouteParams, getDocumentMetadata } from '${provider}'
import { getProject } from '../../../../../rdx-project'
${components}type Params = { slug?: string[] }
async function route(params: Promise<Params>) { return [${id}, ...((await params).slug ?? [])] }
export async function generateStaticParams() { return getDocsRouteParams(await getProject(), ${id}) }
export async function generateMetadata({ params }: { params: Promise<Params> }) { return getDocumentMetadata({ project: await getProject(), slug: await route(params) }) }
export default async function Page({ params }: { params: Promise<Params> }) { return <DocsPage project={await getProject()} slug={await route(params)}${components && ' components={components}'} /> }
`,
  }
}

/** Live or edition routes below a language. */
function localizedDocsRoutes(provider, edition, components) {
  const id = edition && JSON.stringify(edition)
  const up = edition ? '../../../../../../' : '../../../../../'
  const selected = `async function selected(locale: string) {
  const project = await getProject()
  if (!project.localization!.locales.some(entry => entry.path === locale)) notFound()
  return getLocalizedProject(project, locale)
}
`
  return {
    layout: `import { DocsLayout, getLocalizedProject } from '${provider}'
import { notFound } from 'next/navigation'
import { getProject } from '${up}rdx-project'
${selected}export default async function Layout({ children, params }: { children: React.ReactNode, params: Promise<{ locale: string }> }) {
  const { locale } = await params
  return <DocsLayout project={await selected(locale)}${id ? ` edition=${id}` : ''}>{children}</DocsLayout>
}
`,
    page: `import { DocsPage, getDocsRouteParams, getDocumentMetadata, getLocalizedProject } from '${provider}'
import { notFound } from 'next/navigation'
import { getProject } from '../${up}rdx-project'
${components}type Params = { locale: string, slug?: string[] }
${selected}export async function generateStaticParams({ params }: { params: { locale: string } }) {
  return ${id ? `getDocsRouteParams(await selected(params.locale), ${id})` : '[{ slug: [] }, ...getDocsRouteParams(await selected(params.locale))]'}
}
async function route(params: Promise<Params>) {
  const { locale, slug } = await params
  return { project: await selected(locale), slug: ${id ? `[${id}, ...(slug ?? [])]` : 'slug'} }
}
export async function generateMetadata({ params }: { params: Promise<Params> }) { return getDocumentMetadata(await route(params)) }
export default async function Page({ params }: { params: Promise<Params> }) { return <DocsPage {...await route(params)}${components && ' components={components}'} /> }
`,
  }
}

/**
 * Write the routes that depend on the project: one documentation layout per
 * edition and, with languages, root layouts that keep the HTML language correct
 * on the server, without middleware.
 */
export async function prepareProjectRoutes(project, runtime, template) {
  async function safe(file) {
    const parts = file.split('/')
    let current = runtime
    for (const segment of parts) {
      current = path.join(current, segment)
      try {
        if ((await lstat(current)).isSymbolicLink())
          throw new Error(
            `Generated locale routes must not contain links: ${current}`
          )
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    }
    return current
  }
  // An existing public index owns its URL. Keep it when upgrading a project.
  for (const index of ['llms.txt', 'docs/llms.txt']) {
    const hasPublicIndex = await stat(
      path.join(project.rootDir, 'public', ...index.split('/'))
    ).then(
      (entry) => entry.isFile(),
      (error) => {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return false
        throw error
      }
    )
    if (hasPublicIndex)
      await rm(await safe(`app/${index}/route.ts`), { force: true })
  }

  for (const directory of [...retired, ...editionRoots])
    await rm(await safe(directory), { recursive: true, force: true })

  const marker = await safe('.rdx-localization.json')
  let owned = false
  try {
    owned = JSON.parse(await readFile(marker, 'utf8')).version === 1
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const changelog = project.config.plugins.some(
    ({ name }) => name === changelogPluginName
  )
  const rootFiles = changelog
    ? [...defaultFiles, ...changelogFiles]
    : defaultFiles
  if (!changelog) {
    for (const file of changelogFiles) {
      await rm(await safe(`app/${file}`), { force: true })
      if (owned)
        await rm(await safe(`app/(rdx-default)/${file}`), { force: true })
    }
  }
  if (!project.localization) {
    if (owned) {
      for (const file of generated) await rm(await safe(file), { force: true })
      await rm(marker)
    }
    const page = await readFile(
      path.join(template, 'app/docs/(rdx-live)/[[...slug]]/page.tsx'),
      'utf8'
    )
    const provider = page.match(/from '([^']+\/runtime)'/)[1]
    await emitDocsRoutes(
      (edition, components) =>
        edition && docsRoutes(provider, edition, components)
    )
    return
  }
  /** Each edition imports only its own components, or nothing without any. */
  function importComponents(folder, edition) {
    if (!edition)
      return `import { components } from '${'../'.repeat(folder.split('/').length)}rdx-mdx'\n`
    const file = editionComponents(project.rootDir, edition)
    return file
      ? `import * as components from ${JSON.stringify(`${'../'.repeat(folder.split('/').length + 1)}${file.replace(/\.tsx$/, '')}`)}\n`
      : ''
  }
  /** Live pages and one folder per edition, from the given route source. */
  async function emitDocsRoutes(create) {
    const root = project.localization
      ? 'app/(rdx-locales)/[locale]/docs'
      : 'app/docs'
    const editions = project.sources.filter(
      (source) => source.routePrefix && source.redirectTo === undefined
    )
    for (const edition of [undefined, ...editions]) {
      const folder = edition
        ? `(rdx-editions)/${edition.routePrefix}`
        : '(rdx-live)'
      const files = create(
        edition?.routePrefix,
        importComponents(`${root}/${folder}/[[...slug]]`, edition)
      )
      if (!files) continue
      await emit(`${root}/${folder}/layout.tsx`, files.layout)
      await emit(`${root}/${folder}/[[...slug]]/page.tsx`, files.page)
    }
  }
  async function emit(file, content) {
    const target = await safe(file)
    if (!owned) {
      try {
        await lstat(target)
        throw new Error(
          `Conflicting generated locale route: ${target}. Remove the old .rdx/ runtime and prepare again.`
        )
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    }
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, content)
  }
  const layout = await readFile(path.join(template, 'app/layout.tsx'), 'utf8')
  const provider = layout.match(/from '([^']+\/runtime)'/)[1]
  for (const file of rootFiles) {
    const text = await readFile(path.join(template, 'app', file), 'utf8')
    await emit(
      `app/(rdx-default)/${file}`,
      text
        .replace(
          /from '(\.\.\/[^']*rdx-(?:home|mdx|project))'/g,
          "from '../$1'"
        )
        .replace("'./globals.css'", "'../globals.css'")
    )
  }
  await emit(
    'app/(rdx-default)/[...notFound]/page.tsx',
    `import { notFound } from 'next/navigation'\nexport default function Missing() { notFound() }\n`
  )
  // Let missing docs reach the locale's not-found boundary under a base path.
  const prefixed = Boolean(project.config.site.basePath)
  await emit(
    'app/(rdx-locales)/[locale]/layout.tsx',
    `import { RdxLayout, getRdxMetadata, getLocalizedProject } from '${provider}'
${prefixed ? "import { notFound } from 'next/navigation'\n" : ''}import { getProject } from '../../../rdx-project'
import '../../globals.css'
export async function generateStaticParams() { return (await getProject()).localization!.locales.map(locale => ({ locale: locale.path })) }
${prefixed ? '' : 'export const dynamicParams = false\n'}async function configuration(params: Promise<{ locale: string }>) {
  const project = await getProject()
  const { locale } = await params
  if (project.localization!.locales.some(entry => entry.path === locale)) return getLocalizedProject(project, locale).config
  return ${prefixed ? 'notFound()' : 'project.config'}
}
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) { return getRdxMetadata(await configuration(params)) }
export default async function Layout({ children, params }: { children: React.ReactNode, params: Promise<{ locale: string }> }) {
  return <RdxLayout config={await configuration(params)} bodyClassName="antialiased">{children}</RdxLayout>
}
`
  )
  await emit(
    'app/(rdx-locales)/[locale]/page.tsx',
    `import { HomePage, getHomepageMetadata, getLocalizedProject } from '${provider}'
import { notFound, permanentRedirect } from 'next/navigation'
import { getHomepageSeo, getHomepageTranslation } from '../../../rdx-home'
import { getProject } from '../../../rdx-project'
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const project = await getProject()
  const { locale } = await params
  return getHomepageMetadata({ project, locale, ...getHomepageSeo(locale) })
}
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const project = await getProject()
  const { locale } = await params
  const selected = project.localization?.locales.find(entry => entry.path === locale)
  if (!project.config.homepage || !selected) notFound()
  if (selected.code === project.localization!.defaultLocale) permanentRedirect('/')
  return <HomePage project={getLocalizedProject(project, locale)} {...getHomepageTranslation(locale)} />
}
`
  )
  await emit(
    'app/(rdx-locales)/[locale]/not-found.tsx',
    `import { NotFoundPage } from '${provider}'
import { getProject } from '../../../rdx-project'
export default async function Missing() { return <NotFoundPage project={await getProject()} /> }
`
  )
  await emitDocsRoutes((edition, components) =>
    localizedDocsRoutes(provider, edition, components)
  )
  await emit(
    'app/(rdx-locales)/[locale]/rdx-search/[source]/route.ts',
    `import { getSearchResponse, getSearchSources, getLocalizedProject } from '${provider}'
import { getProject } from '../../../../../rdx-project'
export const dynamic = 'force-static'
export const dynamicParams = false
export async function generateStaticParams() {
  const project = await getProject()
  return project.localization!.locales.flatMap(locale => getSearchSources(getLocalizedProject(project, locale.path)).map(source => ({ locale: locale.path, ...source })))
}
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string, source: string }> }) { const { locale, source } = await params; return getSearchResponse(getLocalizedProject(await getProject(), locale), source) }
`
  )
  await emit(
    'app/(rdx-locales)/[locale]/docs/llms.txt/route.ts',
    `import { getLlmIndexResponse, getLocalizedProject } from '${provider}'
import { getProject } from '../../../../../rdx-project'
export const dynamic = 'force-static'
export const dynamicParams = false
export async function generateStaticParams() {
  return (await getProject()).localization!.locales.map(locale => ({ locale: locale.path }))
}
export async function GET(_request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const project = await getProject()
  const { locale } = await params
  if (!project.localization?.locales.some(entry => entry.path === locale)) return new Response(null, { status: 404 })
  return getLlmIndexResponse(getLocalizedProject(project, locale))
}
`
  )
  await writeFile(marker, JSON.stringify({ version: 1 }) + '\n')
  for (const file of rootFiles)
    await rm(await safe(`app/${file}`), { force: true })
  // Without a language in the URL there is nothing to show, only a redirect.
  await rm(await safe(liveDocsLayout), { force: true })
}
