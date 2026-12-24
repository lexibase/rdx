import type { ComponentType, ReactNode } from 'react'

import {
  createRdxProject as createCoreProject,
  getDocsIndex,
  getDocsPaths,
  getRelatedDocumentLinks,
  getProjectDocsPaths,
  getSourceOptions,
  resolveDocsRoute,
  getLocalizedProject,
  getDocsHref,
  getLanguageLinks,
  getTranslationStatus,
  isFallbackPage,
  withBasePath,
} from '@lexibase/rdx-core'
import {
  changelogPluginName,
  getEditPageHref,
  readChangelog,
} from '@lexibase/rdx-core/config'
import type {
  RdxContentSource,
  RdxLocale,
  RdxProject,
  RDXConfig,
  RdxTranslatedHomepageProps,
} from '@lexibase/rdx-types'
import { Button } from '@lexibase/rdx-ui/components/button'
import { Callout } from '@lexibase/rdx-ui/components/callout'
import { LanguageDropdown } from '@lexibase/rdx-ui/components/language-dropdown'
import {
  DocsLanguageDropdown,
  DocsNavigation,
  DocsVersionDropdown,
  type DocsVersionOption,
} from '@lexibase/rdx-ui/components/docs-navigation'
import { DocsToc } from '@lexibase/rdx-ui/components/docs-toc'
import { DocsPageTransition } from '@lexibase/rdx-ui/components/docs-page-transition'
import { DocsSearch } from '@lexibase/rdx-ui/components/docs-search'
import { Home, HomeSection } from '@lexibase/rdx-ui/components/home'
import { SkipLink } from '@lexibase/rdx-ui/components/skip-link'
import { CodeWrapScript } from '@lexibase/rdx-ui/components/code-wrap-script'
import {
  ChangelogBadges,
  ChangelogContent,
  CopyReleaseLink,
} from '@lexibase/rdx-ui/components/changelog-navigation'
import { FooterCredit } from '@lexibase/rdx-ui/components/footer-credit'
import { EditPageLink } from '@lexibase/rdx-ui/components/edit-page-link'
import { DocumentLastUpdated } from '@lexibase/rdx-ui/components/document-last-updated'
import {
  DocumentPrerequisites,
  RelatedDocuments,
} from '@lexibase/rdx-ui/components/related-documents'
import { CopyPage } from '@lexibase/rdx-ui/components/copy-page'
import { BrandLogo } from '@lexibase/rdx-ui/components/brand-logo'
import { getMdxComponents } from '@lexibase/rdx-ui/components/mdx-components'
import {
  formatMessage,
  getInterfaceLabels,
  getMessages,
  registerInterfaceLabels,
} from '@lexibase/rdx-ui/lib/i18n'
import { LocaleProvider } from '@lexibase/rdx-ui/providers/locale-provider'
import { Navbar } from '@lexibase/rdx-ui/components/navbar'
import { NotFound } from '@lexibase/rdx-ui/components/not-found'
import { LocalizedNotFound } from '@lexibase/rdx-ui/components/localized-not-found'
import { VersionDropdown } from '@lexibase/rdx-ui/components/version-dropdown'
import { ThemeProvider } from '@lexibase/rdx-ui/providers/theme-provider'
import { notFound, redirect, permanentRedirect } from 'next/navigation'

import { compileDocumentation } from './mdx'
import { getMarkdownHref } from './markdown'
import { getDocumentLastUpdated } from './document-date'

export { getDocumentLastUpdated } from './document-date'

export { getProjectDocsPaths, getLocalizedProject } from '@lexibase/rdx-core'

/**
 * Load the project and make each language's `_labels.json` interface text
 * available to server components before any page renders.
 */
export async function createRdxProject(
  ...args: Parameters<typeof createCoreProject>
) {
  const project = await createCoreProject(...args)
  registerInterfaceLabels(project.config.lang, project.labels?.interface)
  for (const locale of project.localization?.locales ?? []) {
    if (locale.code === project.localization!.defaultLocale) continue
    registerInterfaceLabels(
      locale.code,
      getLocalizedProject(project, locale.path).labels?.interface
    )
  }
  return project
}
export { getSearchResponse, getSearchSources } from './search'
export { getChangelogFeedResponse } from './changelog-feed'
export { getSourceRobots, getRdxRobots, getRdxSitemap } from './indexing'
export {
  getLlmIndexResponse,
  getRootLlmIndexResponse,
  getMarkdownHref,
  getMarkdownPaths,
  getChangelogMarkdownResponse,
  getMarkdownResponse,
  getDocumentMarkdownResponse,
  parseMarkdownPath,
  markdownNotFound,
} from './markdown'
export {
  getDocumentMetadata,
  getHomepageMetadata,
  getPageMetadata,
  getRdxMetadata,
} from './metadata'

export function RdxLayout({
  children,
  config,
  bodyClassName,
}: {
  children: ReactNode
  config: RDXConfig
  bodyClassName?: string
}) {
  return (
    <html suppressHydrationWarning lang={config.lang ?? 'en'}>
      <body className={bodyClassName}>
        <CodeWrapScript />
        <ThemeProvider
          disableTransitionOnChange
          enableSystem
          attribute="class"
          defaultTheme={config.theme?.defaultTheme ?? 'system'}
        >
          <LocaleProvider
            lang={config.lang}
            labels={getInterfaceLabels(config.lang)}
          >
            <SkipLink lang={config.lang} />
            <div className="flex flex-col h-dvh">{children}</div>
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}

function homepageHref(project: RdxProject, locale: RdxLocale | undefined) {
  return locale && locale.code !== project.localization?.defaultLocale
    ? `/${locale.path}`
    : '/'
}

function logoSource(config: RDXConfig) {
  const source = config.navbar?.logo
  return typeof source === 'string'
    ? withBasePath(source, config.basePath)
    : source
}

/**
 * Documentation layouts keep the header while readers change pages, so its
 * version and language links follow the URL (`followPage`). Elsewhere they lead
 * to the first page of each edition.
 */
function RdxHeader({
  project,
  source = project.sources[0]!,
  followPage = false,
  onHomepage = false,
}: {
  project: RdxProject
  source?: RdxContentSource
  followPage?: boolean
  onHomepage?: boolean
}) {
  const { config } = project
  const messages = getMessages(config.lang)
  const pages = getDocsPaths(getSourceOptions(project, source))
  const location = { root: getDocsHref(project, source), first: pages[0] }
  const options: DocsVersionOption[] = project.sources
    .filter((edition) => edition.redirectTo === undefined)
    .map((edition) => {
      const available = getDocsPaths(getSourceOptions(project, edition))
      const known = new Set(available)
      const destination =
        pages[0] && known.has(pages[0]) ? pages[0] : available[0]
      return {
        root: getDocsHref(project, edition),
        missing: followPage ? pages.filter((page) => !known.has(page)) : [],
        id: edition.id,
        label:
          edition.id === 'current'
            ? messages.current
            : formatMessage(messages.version, { version: edition.label }),
        ...(edition.id === 'current' ? {} : { shortLabel: edition.label }),
        kind:
          edition.id === 'current'
            ? 'live'
            : edition.badge === 'Archived'
              ? 'archived'
              : 'version',
        href: getDocsHref(project, edition, destination),
      }
    })
  const languages = {
    lang: config.lang,
    current: project.locale?.code ?? project.localization?.defaultLocale ?? '',
    contributionUrl: project.localization?.contributionUrl,
  }
  const languageOptions = (links: ReturnType<typeof getLanguageLinks>) =>
    links.map((link) => ({
      ...link,
      href: withBasePath(link.href, config.basePath),
    }))
  return (
    <Navbar
      lang={config.lang}
      title={config.navbar?.title ?? ''}
      search={
        config.search ? (
          <DocsSearch
            docsRoot={getDocsHref(project)}
            indexUrl={withBasePath(
              `${project.locale ? `/${project.locale.path}` : ''}/rdx-search/${encodeURIComponent(source.routePrefix || '_')}`,
              config.basePath
            )}
            version={
              source.id === 'current'
                ? messages.current
                : formatMessage(messages.version, { version: source.label })
            }
          />
        ) : undefined
      }
      siteTitle={config.metadata.applicationName}
      logo={<BrandLogo source={logoSource(config)} className="size-5" />}
      homeHref={
        config.homepage?.enabled
          ? homepageHref(project, project.locale)
          : getDocsHref(project)
      }
      docsHref={getDocsHref(project, source)}
      docsSection={getDocsHref(project)}
      changelogHref={
        config.plugins.some(({ name }) => name === changelogPluginName)
          ? '/changelog'
          : undefined
      }
      languageMenu={
        project.localization ? (
          followPage ? (
            <DocsLanguageDropdown
              {...languages}
              options={languageOptions(getLanguageLinks(project, source))}
              location={location}
            />
          ) : (
            <LanguageDropdown
              {...languages}
              options={languageOptions(
                onHomepage
                  ? project.localization.locales.map((locale) => ({
                      code: locale.code,
                      label: locale.label,
                      href: homepageHref(project, locale),
                    }))
                  : getLanguageLinks(project, source, pages[0])
              )}
            />
          )
        ) : undefined
      }
      versionMenu={
        project.sources.length > 1 ? (
          followPage ? (
            <DocsVersionDropdown
              options={options}
              currentId={source.id}
              location={location}
            />
          ) : (
            <VersionDropdown options={options} currentId={source.id} />
          )
        ) : undefined
      }
      github={config.navbar?.actions?.github}
      showToggleMode={config.navbar?.actions?.showToggleMode}
    />
  )
}

export async function ChangelogPage({
  project,
  showHeader = true,
  versions,
}: {
  project: RdxProject
  showHeader?: boolean
  versions?: readonly string[]
}) {
  const { config } = project
  if (!config.plugins.some(({ name }) => name === changelogPluginName))
    notFound()

  const formatDate = new Intl.DateTimeFormat(config.lang, {
    dateStyle: 'long',
    timeZone: 'UTC',
  })
  const entries = await Promise.all(
    readChangelog(project.rootDir)
      .filter((entry) => versions?.includes(entry.version) ?? true)
      .map(async (entry) => ({
        ...entry,
        rendered: await compileDocumentation(
          entry.content,
          getMdxComponents(config.lang),
          {
            sourceRoot: project.rootDir,
            sourcePath: entry.sourcePath,
            documents: [],
            publicHref: (href) => withBasePath(href, config.basePath),
          },
          project.syntaxGrammars,
          config.syntaxHighlighting?.themes
        ),
      }))
  )

  return (
    <>
      {showHeader && <RdxHeader project={project} />}
      <main
        id="rdx-main"
        tabIndex={-1}
        className="rdx-scroll-fade relative min-h-0 flex-1 overflow-y-auto outline-none motion-safe:scroll-smooth"
      >
        <ChangelogContent
          feedHref={withBasePath('/changelog/rss.xml', config.basePath)}
          releases={entries.map(
            ({ version, date, title, badges, links, rendered }) => ({
              version,
              badges,
              note: (
                <>
                  <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <time dateTime={date}>
                        {formatDate.format(new Date(date))}
                      </time>
                      <a
                        href={`#v${version}`}
                        className="font-mono hover:underline"
                      >
                        v{version}
                      </a>
                      <CopyReleaseLink version={version} />
                    </div>
                    <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
                      <ChangelogBadges badges={badges} />
                      <CopyPage
                        project={config.metadata.applicationName}
                        indexHref={withBasePath('/llms.txt', config.basePath)}
                        href={withBasePath(
                          getMarkdownHref(
                            `/changelog/${encodeURIComponent(version)}`
                          ),
                          config.basePath
                        )}
                      />
                    </div>
                  </div>
                  <div className="mb-4">
                    <h2 className="text-xl font-semibold">{title}</h2>
                    {links.length > 0 && (
                      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                        {links.map(({ label, href }, index) => (
                          <li key={index} className="min-w-0">
                            <Button
                              variant="link"
                              size="sm"
                              className="h-auto px-0 text-rdx-selected whitespace-normal wrap-anywhere"
                              href={href}
                              prefetch={false}
                            >
                              {label}
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col gap-4">
                    {rendered.content}
                  </div>
                </>
              ),
            })
          )}
        />
      </main>
    </>
  )
}

export function HomePage({
  project,
  translatedComponent: TranslatedHome,
  messages,
}: {
  project: RdxProject
  translatedComponent?: ComponentType<RdxTranslatedHomepageProps>
  messages?: Record<string, unknown>
}) {
  const { config } = project
  const docsHref = getDocsHref(project)
  if (!config.homepage?.enabled) redirect(docsHref)
  const homepage = config.homepage
  const CustomHome = homepage.component
  const docsLabel = getMessages(config.lang).docs
  const source = project.sources[0]!
  const categories =
    CustomHome || TranslatedHome
      ? []
      : getDocsIndex(getSourceOptions(project, source))
  const firstPage = categories[0]?.pages[0]
  return (
    <>
      <RdxHeader project={project} onHomepage />
      <main
        id="rdx-main"
        tabIndex={-1}
        className="rdx-scroll-fade relative flex-1 min-h-0 overflow-y-auto"
      >
        {CustomHome ? (
          <CustomHome
            lang={config.lang}
            docsHref={docsHref}
            basePath={config.basePath}
          />
        ) : TranslatedHome ? (
          <TranslatedHome
            lang={config.lang}
            docsHref={docsHref}
            basePath={config.basePath}
            t={(text) => {
              const translation =
                messages && Object.hasOwn(messages, text)
                  ? messages[text]
                  : undefined
              return typeof translation === 'string' && translation.trim()
                ? translation
                : text
            }}
          />
        ) : (
          <Home
            title={homepage.title ?? config.metadata.applicationName}
            logo={<BrandLogo source={logoSource(config)} className="size-5" />}
            description={homepage.description ?? config.description}
            buttons={
              homepage.buttons?.map((button) => ({
                ...button,
                href:
                  project.locale && /^\/docs(?:[/?#]|$)/.test(button.href)
                    ? `/${project.locale.path}${button.href}`
                    : button.href,
              })) ?? [{ label: docsLabel, href: docsHref }]
            }
            previewTitle={firstPage?.title}
            previewDescription={firstPage?.description}
          >
            {categories.length > 0 && (
              <HomeSection
                aria-labelledby="home-docs-title"
                className="border-t bg-muted/20"
              >
                <div className="mx-auto w-full max-w-6xl">
                  <h2
                    id="home-docs-title"
                    className="text-3xl font-semibold tracking-tight sm:text-4xl"
                  >
                    {docsLabel}
                  </h2>
                  <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {categories.map((category) => {
                      const page = category.pages[0]!
                      return (
                        <li key={category.id}>
                          <Button
                            href={getDocsHref(project, source, page.slug)}
                            variant="link"
                            className="h-auto whitespace-normal p-0 text-left"
                          >
                            {category.title}
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </HomeSection>
            )}
          </Home>
        )}
      </main>
    </>
  )
}

export function NotFoundPage({ project }: { project: RdxProject }) {
  if (project.localization) {
    const { config, localization } = project
    return (
      <LocalizedNotFound
        locales={localization.locales.map((locale) => ({
          ...locale,
          href: withBasePath(`/${locale.path}/docs`, config.basePath),
        }))}
        defaultLocale={localization.defaultLocale}
        homepage={!!config.homepage?.enabled}
        brand={{
          title: config.navbar?.title,
          siteTitle: config.metadata.applicationName,
          github: config.navbar?.actions?.github,
          showToggleMode: config.navbar?.actions?.showToggleMode,
          logo: <BrandLogo source={logoSource(config)} className="size-5" />,
        }}
      />
    )
  }
  return (
    <>
      <RdxHeader project={project} />
      <NotFound lang={project.config.lang} />
    </>
  )
}

/** Editions with their own routes. The rest is served beside the live pages. */
function hasOwnRoutes(source: RdxContentSource) {
  return !!source.routePrefix && source.redirectTo === undefined
}

/** Static pages of one edition's routes, or of the live ones without `edition`. */
export function getDocsRouteParams(project: RdxProject, edition?: string) {
  const routes = getProjectDocsPaths(project).map((path) => path.split('/'))
  if (edition)
    return routes
      .filter(([prefix]) => prefix === edition)
      .map(([, ...slug]) => ({ slug }))
  // Without a language in the URL, one route redirects every edition.
  const separate = new Set(
    project.localization && !project.locale
      ? []
      : project.sources.filter(hasOwnRoutes).map((entry) => entry.routePrefix)
  )
  return routes
    .filter(([prefix]) => !separate.has(prefix!))
    .map((slug) => ({ slug }))
}

/**
 * The header and page tree of one edition. Next.js keeps a layout mounted while
 * readers move between its pages: only the page and its contents list change.
 */
export function DocsLayout({
  project,
  edition,
  children,
}: {
  project: RdxProject
  /** Route prefix of the edition; omitted for the live documentation. */
  edition?: string
  children: ReactNode
}) {
  const source = edition
    ? project.sources.find((entry) => entry.routePrefix === edition)
    : project.sources[0]
  // The page answers with a redirect or a 404 of its own.
  if (!source || source.redirectTo !== undefined) return children
  const categories = getDocsIndex(getSourceOptions(project, source)).map(
    (category) => ({
      title: category.title,
      links: category.pages.map((page) => ({
        label: page.navTitle ?? page.title,
        highlighting: page.highlighting,
        href: getDocsHref(project, source, page.slug),
      })),
    })
  )
  const first = getDocsPaths(getSourceOptions(project, source))[0]
  return (
    <>
      <RdxHeader project={project} source={source} followPage />
      {first ? (
        <div className="flex flex-1 min-h-0 overflow-hidden relative">
          <DocsNavigation
            categories={categories}
            location={{ root: getDocsHref(project, source), first }}
          />
          {children}
        </div>
      ) : (
        children
      )}
    </>
  )
}

/** One document with its contents list, rendered inside `DocsLayout`. */
export async function DocsPage({
  slug,
  project,
}: {
  slug?: string[]
  project: RdxProject
}) {
  if (project.localization && !project.locale)
    permanentRedirect(getDocsHref(project, project.sources[0], slug?.join('/')))
  const messages = getMessages(project.config.lang)
  const {
    source,
    slug: currentSlug,
    document,
    categories,
  } = resolveDocsRoute(project, slug)
  if (source.redirectTo !== undefined) {
    const destination = getDocsHref(
      project,
      project.sources.find((entry) => entry.routePrefix === source.redirectTo),
      (source.routePrefix ? slug?.slice(1) : slug)?.join('/')
    )
    // Hidden live docs point at the latest edition, which changes per release.
    if (!source.routePrefix) redirect(destination)
    permanentRedirect(destination)
  }
  if (!currentSlug)
    return (
      <main id="rdx-main" tabIndex={-1} className="p-8">
        <h1>{messages.documentationReady}</h1>
        <p>{messages.addDocument}</p>
      </main>
    )
  if (!document) notFound()
  const fallback = isFallbackPage(project, source, document.sourcePath)
  const editHref = fallback
    ? undefined
    : getEditPageHref(project, source, document.sourcePath)
  const primaryLocale = (
    source.localization ?? project.localization
  )?.locales.find(
    (locale) => locale.code === project.localization!.defaultLocale
  )
  const originalProject =
    fallback && primaryLocale
      ? getLocalizedProject(project, primaryLocale.path)
      : project
  const contentSource = originalProject.sources.find(
    (entry) => entry.id === source.id
  )!
  const contentOptions = getSourceOptions(originalProject, contentSource)
  const contentCategories = fallback
    ? resolveDocsRoute(originalProject, slug).categories
    : categories
  const contentLanguage = fallback ? primaryLocale!.code : project.config.lang
  const translationFallbackDir = getSourceOptions(
    project,
    source
  ).fallbackDocsDir
  const outdatedTranslation =
    !fallback &&
    !!primaryLocale &&
    !!translationFallbackDir &&
    getTranslationStatus(document, translationFallbackDir).state === 'outdated'
  const primaryProject = outdatedTranslation
    ? getLocalizedProject(project, primaryLocale!.path)
    : undefined
  const originalHref = primaryProject
    ? withBasePath(
        getDocsHref(
          primaryProject,
          primaryProject.sources.find((entry) => entry.id === source.id),
          currentSlug
        ),
        project.config.basePath
      )
    : undefined
  const lastUpdated = getDocumentLastUpdated(
    originalProject,
    contentSource,
    document.sourcePath
  )
  const documentLinks = {
    sourceRoot: contentOptions.docsDir,
    sourcePath: document.sourcePath,
    routePrefix: source.routePrefix,
    basePath: contentSource.basePath,
    virtualPaths: !!contentOptions.fallbackDocsDir,
    documents: contentCategories.flatMap((category) => category.pages),
  }
  const { content } = await compileDocumentation(
    document.content,
    getMdxComponents(project.config.lang),
    {
      ...documentLinks,
      ...(project.config.basePath
        ? {
            publicHref: (href: string) =>
              withBasePath(href, project.config.basePath),
          }
        : {}),
    },
    originalProject.syntaxGrammars,
    originalProject.config.syntaxHighlighting?.themes
  )
  const description =
    typeof document.frontmatter.description === 'string'
      ? document.frontmatter.description
      : null
  const hrefFor = (pageSlug: string) => getDocsHref(project, source, pageSlug)
  const prerequisites = getRelatedDocumentLinks(
    document.frontmatter.prerequisites,
    documentLinks,
    currentSlug,
    (page) => hrefFor(page.slug),
    'prerequisites'
  )
  const relatedLinks = getRelatedDocumentLinks(
    document.frontmatter.related,
    documentLinks,
    currentSlug,
    (page) => hrefFor(page.slug)
  )
  const markdownHref = fallback
    ? undefined
    : withBasePath(
        getMarkdownHref(hrefFor(currentSlug)),
        project.config.basePath
      )
  const pages = categories.flatMap((category) => category.pages)
  const index = pages.findIndex((page) => page.slug === currentSlug)
  const title = pages[index]?.title ?? currentSlug
  const previous = pages[index - 1]
  const next = pages[index + 1]
  const category = categories.find((entry) =>
    entry.pages.some((page) => page.slug === currentSlug)
  )
  return (
    <div
      data-rdx-docs-scroll
      className="rdx-scroll-fade relative flex-1 min-w-0 h-full overflow-y-auto outline-none"
    >
      {project.config.TOC && (
        <DocsToc
          key={hrefFor(currentSlug)}
          editHref={editHref}
          lang={project.config.lang}
        />
      )}
      <DocsPageTransition
        previousHref={previous ? hrefFor(previous.slug) : undefined}
        nextHref={next ? hrefFor(next.slug) : undefined}
      >
        <section className="w-full min-h-full bg-background px-7 flex flex-col gap-5 pt-6 pb-8 md:py-8">
          <main
            id="rdx-main"
            lang={contentLanguage}
            tabIndex={-1}
            className="w-full flex flex-col gap-5 md:mx-auto md:max-w-page flex-1 outline-none"
          >
            {fallback && (
              <Callout
                lang={project.config.lang}
                variant="note"
                title={messages.translationUnavailable}
                data-rdx-translation-fallback
              >
                <p>
                  {formatMessage(messages.translationFallback, {
                    requested: project.locale!.label,
                    original: primaryLocale!.label,
                  })}
                </p>
                <div className="flex flex-wrap items-center gap-x-2">
                  <Button
                    variant="link"
                    nativeButton={false}
                    render={
                      <a
                        href={withBasePath(
                          getDocsHref(
                            originalProject,
                            contentSource,
                            currentSlug
                          ),
                          project.config.basePath
                        )}
                        hrefLang={contentLanguage}
                      />
                    }
                  >
                    {messages.viewOriginal}
                  </Button>
                  {project.localization?.contributionUrl && (
                    <Button
                      variant="link"
                      href={project.localization.contributionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-rdx-translate-page
                    >
                      {messages.translateThisPage}
                      <span className="sr-only">
                        {' '}
                        ({messages.opensInNewTab})
                      </span>
                    </Button>
                  )}
                </div>
              </Callout>
            )}
            {outdatedTranslation && (
              <Callout
                lang={project.config.lang}
                variant="warning"
                title={messages.translationOutdated}
                data-rdx-translation-outdated
              >
                <p>
                  {formatMessage(messages.translationOutdatedMessage, {
                    original: primaryLocale!.label,
                  })}
                </p>
                <div className="flex flex-wrap items-center gap-x-2">
                  <Button
                    variant="link"
                    nativeButton={false}
                    render={
                      <a href={originalHref} hrefLang={primaryLocale!.code} />
                    }
                  >
                    {messages.viewOriginal}
                  </Button>
                  {project.localization?.contributionUrl && (
                    <Button
                      variant="link"
                      href={project.localization.contributionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-rdx-translate-page
                    >
                      {messages.translateThisPage}
                      <span className="sr-only">
                        {' '}
                        ({messages.opensInNewTab})
                      </span>
                    </Button>
                  )}
                </div>
              </Callout>
            )}
            <header className="mb-6">
              {source.badge && (
                <p className="text-sm text-muted-foreground mb-4">
                  {source.badge === 'Archived'
                    ? messages.archivedVersion
                    : source.badge}
                </p>
              )}
              <span className="text-xs text-zinc-600 font-semibold uppercase block -mb-0.5">
                {category?.title}
              </span>
              <div className="mb-2 flex flex-wrap items-start gap-x-4 gap-y-2">
                <h1 className="min-w-0 max-w-full break-words text-4xl font-bold uppercase">
                  {title}
                </h1>
                {markdownHref && (
                  <CopyPage
                    key={markdownHref}
                    href={markdownHref}
                    project={project.config.metadata.applicationName}
                    indexHref={withBasePath(
                      '/llms.txt',
                      project.config.basePath
                    )}
                  />
                )}
              </div>
              {description && (
                <p className="text-sm text-muted-foreground max-w-[726px]">
                  {description}
                </p>
              )}
              <DocumentPrerequisites
                links={prerequisites}
                lang={project.config.lang}
              />
            </header>
            <div className="h-full w-full flex-1 max-w-[960px]">{content}</div>
          </main>
          <footer className="flex flex-col gap-6 pt-3">
            <RelatedDocuments links={relatedLinks} lang={project.config.lang} />
            {(editHref || lastUpdated) && (
              <div className="flex flex-col gap-2 not-first:mt-4">
                {editHref && (
                  <EditPageLink
                    href={editHref}
                    lang={project.config.lang}
                    className="xl:[body:has([data-rdx-toc])_&]:hidden"
                  />
                )}
                <DocumentLastUpdated
                  date={lastUpdated}
                  lang={project.config.lang}
                />
              </div>
            )}
            <section className="mt-4 mb-10 flex w-full items-center justify-between md:mx-auto md:max-w-page">
              {previous ? (
                <Button
                  variant="outline"
                  size="sm"
                  href={hrefFor(previous.slug)}
                  transitionTypes={['rdx-doc-back']}
                >
                  {previous.title}
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  {messages.previous}
                </Button>
              )}
              {next ? (
                <Button
                  variant="outline"
                  size="sm"
                  href={hrefFor(next.slug)}
                  transitionTypes={['rdx-doc-forward']}
                >
                  {next.title}
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled>
                  {messages.next}
                </Button>
              )}
            </section>
            <FooterCredit
              lang={project.config.lang}
              name={project.config.metadata.applicationName}
              since={project.config.metadata.since}
            />
          </footer>
        </section>
      </DocsPageTransition>
    </div>
  )
}
