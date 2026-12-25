import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, readFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import {
  createRdxProject,
  defineConfig,
  resolveConfig,
  getProjectDocsPaths,
  resolveDocsRoute,
  getDocsIndex,
  getDocument,
  createDocumentLinkResolver,
} from '../dist/index.js'
import { getEditPageHref } from '../dist/config/index.js'

async function fixture(t) {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), 'rdx-core-'))
  t.after(() => rm(rootDir, { recursive: true, force: true }))
  await mkdir(path.join(rootDir, 'docs/guides'), { recursive: true })
  await writeFile(
    path.join(rootDir, 'docs/guides/intro.mdx'),
    '---\ntitle: Intro\n---\nLive documentation'
  )
  return rootDir
}

test('edit links use the live file path within the project', () => {
  const site = { name: 'Docs' }
  const baseUrl = 'https://github.com/example/docs/edit/main/apps/web/'
  const rootDir = path.resolve('example-project')
  const file = path.join(
    rootDir,
    'locale',
    'pt-br',
    'docs',
    'Quick start #1.md'
  )
  const source = { id: 'current' }
  const project = {
    rootDir,
    config: resolveConfig({ site, docs: { editLink: baseUrl } }),
  }
  assert.equal(
    getEditPageHref(project, source, file),
    `${baseUrl}locale/pt-br/docs/Quick%20start%20%231.md`
  )
  assert.equal(getEditPageHref(project, { id: '1.0.0' }, file), undefined)
  assert.equal(
    getEditPageHref(project, source, path.resolve('outside.md')),
    undefined
  )
  assert.equal(
    getEditPageHref({ rootDir, config: resolveConfig({ site }) }, source, file),
    undefined
  )
  for (const baseUrl of [
    'javascript:alert(1)',
    'https://user@example.com/edit/main',
    'https://example.com/edit/main?ref=main',
  ]) {
    assert.throws(
      () => resolveConfig({ site, docs: { editLink: baseUrl } }),
      /docs\.editLink/
    )
  }
})

test('configuration defaults enable search and the table of contents', () => {
  const input = { site: { name: 'RDX' } }
  assert.equal(defineConfig(input), input)
  assert.deepEqual(resolveConfig(input), {
    site: { name: 'RDX', description: '', lang: 'en' },
    navbar: {},
    homepage: false,
    docs: { search: true, toc: true },
    theme: 'system',
    seo: {},
    plugins: [],
  })
})

test('numbered source names order the sidebar without becoming route segments', async (t) => {
  const root = await fixture(t)
  const docsDir = path.join(root, 'docs')
  const category = path.join(docsDir, '02-getting-started')
  await mkdir(path.join(category, '01-details'), { recursive: true })
  await writeFile(
    path.join(category, '08-install.mdx'),
    '---\ntitle: Install the framework\nnavTitle: Install\nhighlighting: important\norder: 0\nlink_position: 99\n---\nInstall the package.'
  )
  await writeFile(path.join(category, '01-intro.md'), 'Introduction')
  const detail = path.join(category, '01-details', '03-config.md')
  await writeFile(detail, 'Configuration details')

  const [first] = getDocsIndex({ docsDir })
  assert.equal(first.title, 'Getting Started')
  assert.deepEqual(
    first.pages.map((page) => page.slug),
    [
      'getting-started/install',
      'getting-started/intro',
      'getting-started/details/config',
    ]
  )
  assert.equal(first.pages[0].title, 'Install the framework')
  assert.equal(first.pages[0].navTitle, 'Install')
  assert.equal(first.pages[0].highlighting, 'important')
  assert.equal(first.pages[1].highlighting, undefined)
  assert.equal(first.pages[1].navTitle, undefined)
  assert.equal(
    getDocument('getting-started/details/config', { docsDir }).sourcePath,
    detail
  )

  const translated = path.join(root, 'locale/pt-br/docs')
  const translatedCategory = path.join(translated, '04-getting-started')
  await mkdir(translatedCategory, { recursive: true })
  const translatedIntro = path.join(translatedCategory, '03-intro.md')
  await writeFile(
    translatedIntro,
    '---\nnavTitle: Introdução\nhighlighting: new\n---\nTexto em português.'
  )
  const options = { docsDir: translated, fallbackDocsDir: docsDir }
  const [localized] = getDocsIndex(options)
  assert.equal(localized.pages[1].navTitle, 'Introdução')
  assert.equal(localized.pages[1].highlighting, 'new')
  assert.equal(
    getDocument('getting-started/intro', options).sourcePath,
    translatedIntro
  )
  assert.equal(
    getDocument('getting-started/details/config', options).sourcePath,
    detail
  )
  const resolveLink = createDocumentLinkResolver({
    sourceRoot: translated,
    sourcePath: translatedIntro,
    virtualPaths: true,
    documents: localized.pages,
  })
  assert.equal(
    resolveLink('./01-details/03-config.md'),
    '/docs/getting-started/details/config'
  )

  await writeFile(path.join(category, '99-intro.mdx'), 'Collision')
  assert.throws(
    () => getDocsIndex({ docsDir }),
    /Duplicate documentation route "getting-started\/intro"/
  )
  assert.throws(
    () => getDocument('getting-started/intro', { docsDir }),
    /Duplicate documentation route/
  )
})

test('historical prefixes resolve content but do not multiply static pages, and reject unsafe redirect targets', async (t) => {
  const rootDir = await fixture(t)
  const source = {
    id: 'release',
    label: '1.1.0',
    routePrefix: '1.1.0',
    docsDir: 'docs',
  }
  const alias = {
    id: 'old',
    label: '1.0.0',
    routePrefix: '1.0.0',
    docsDir: 'docs',
    redirectTo: '1.1.0',
  }
  const input = (entries) => ({
    site: { name: 'Test' },
    plugins: [
      { name: 'releases', apiVersion: 1, setup: () => ({ sources: entries }) },
    ],
  })
  const project = await createRdxProject(input([source, alias]), { rootDir })
  assert.deepEqual(getProjectDocsPaths(project), [
    'guides/intro',
    '1.1.0/guides/intro',
  ])
  assert.equal(
    resolveDocsRoute(project, ['1.0.0', 'guides', 'intro']).source.redirectTo,
    '1.1.0'
  )
  for (const redirectTo of ['missing', '1.0.0', '../outside', 3]) {
    await assert.rejects(
      createRdxProject(input([source, { ...alias, redirectTo }]), { rootDir }),
      /redirectTo/
    )
  }
  await assert.rejects(
    createRdxProject(input([source, { ...alias, docsDir: 'other' }]), {
      rootDir,
    }),
    /redirectTo/
  )
})

test('a plugin can replace the live docs with one of its published editions', async (t) => {
  const rootDir = await fixture(t)
  const release = {
    id: 'release',
    label: '1.1.0',
    routePrefix: '1.1.0',
    docsDir: 'docs',
  }
  const alias = {
    ...release,
    id: 'old',
    routePrefix: '1.0.0',
    redirectTo: '1.1.0',
  }
  const plugin = (liveRedirect, name = 'releases') => ({
    name,
    apiVersion: 1,
    setup: () => ({ sources: [release, alias], liveRedirect }),
  })
  const input = (...plugins) => ({
    site: { name: 'Test' },
    plugins,
  })
  const project = await createRdxProject(input(plugin('1.1.0')), { rootDir })
  assert.equal(project.sources[0].id, 'current')
  assert.equal(project.sources[0].redirectTo, '1.1.0')
  assert.deepEqual(getProjectDocsPaths(project), ['1.1.0/guides/intro'])
  assert.equal(
    resolveDocsRoute(project, ['guides', 'intro']).source.redirectTo,
    '1.1.0'
  )
  for (const target of ['missing', '1.0.0', '', 3])
    await assert.rejects(
      createRdxProject(input(plugin(target)), { rootDir }),
      /liveRedirect/
    )
  await assert.rejects(
    createRdxProject(
      input(plugin('1.1.0'), {
        name: 'other',
        apiVersion: 1,
        setup: () => ({ liveRedirect: '1.1.0' }),
      }),
      { rootDir }
    ),
    /Only one plugin may replace the live documentation/
  )
})

test('docsDir is rejected even when it repeats the fixed docs/ convention', () => {
  for (const docsDir of ['docs', 'content', '..', undefined])
    assert.throws(
      () => resolveConfig({ site: { name: 'Docs' }, docsDir }),
      /docsDir is not configurable.*docs\//
    )
})

test('boolean options accept only booleans', () => {
  const site = { name: 'Docs' }
  for (const value of [true, false]) {
    const docs = { search: value, toc: value }
    const config = resolveConfig({ site, docs, homepage: value })
    assert.deepEqual(config.docs, docs)
    assert.equal(config.homepage, value)
  }
  for (const value of ['true', 0, 1, null, []]) {
    for (const [input, field] of [
      [{ docs: { search: value } }, 'docs.search'],
      [{ docs: { toc: value } }, 'docs.toc'],
      [{ homepage: value }, 'homepage'],
      [{ navbar: { themeToggle: value } }, 'navbar.themeToggle'],
    ])
      assert.throws(
        () => resolveConfig({ site, ...input }),
        (error) => error.message.includes(`${field} must be a boolean`)
      )
  }
})

test('analytics accepts Vercel or the script tag of another service', () => {
  const site = { name: 'Docs' }
  assert.equal(resolveConfig({ site }).analytics, undefined)
  for (const analytics of [
    'vercel',
    { script: '/stats.js' },
    {
      script: 'https://static.cloudflareinsights.com/beacon.min.js',
      attributes: { type: 'module', 'data-cf-beacon': '{"token": "abc"}' },
    },
  ])
    assert.deepEqual(resolveConfig({ site, analytics }).analytics, analytics)
})

test('invalid options fail with the exact configuration field', () => {
  const site = { name: 'Docs' }
  for (const [input, field] of [
    [{}, 'site.name is required'],
    [{ site, docsDirectory: 'content' }, 'docsDirectory'],
    [{ site, theme: 'purple' }, 'theme must be'],
    [{ site, theme: ['dark'] }, 'theme must be'],
    [{ site, docs: { TOC: true } }, 'docs.TOC'],
    [{ site, docs: { code: { wrap: true } } }, 'docs.code.wrap'],
    [{ site, navbar: { links: [] } }, 'navbar.links'],
    [{ site, plugins: ['not-a-plugin'] }, 'plugins[0]'],
    [{ site, analytics: true }, "analytics must be 'vercel'"],
    [{ site, analytics: 'google' }, "analytics must be 'vercel'"],
    [{ site, analytics: {} }, 'analytics.script must be'],
    [{ site, analytics: { script: 'script.js' } }, 'analytics.script must be'],
    [
      { site, analytics: { script: '<script src="https://a.test/a.js">' } },
      'analytics.script must be',
    ],
    [{ site, analytics: { script: '//a.test/a.js' } }, 'analytics.script'],
    [{ site, analytics: { src: '/a.js' } }, 'analytics.src'],
    ...['src', 'onload', 'async'].map((name) => [
      { site, analytics: { script: '/a.js', attributes: { [name]: 'x' } } },
      `analytics.attributes.${name} is not supported`,
    ]),
    [
      {
        site,
        analytics: { script: '/a.js', attributes: { 'data-id': 1 } },
      },
      'analytics.attributes.data-id must be a string',
    ],
  ])
    assert.throws(
      () => resolveConfig(input),
      (error) =>
        error.name === 'RdxConfigError' && error.message.includes(field)
    )
})

test('GitHub accepts only HTTP(S) URLs and is omitted to hide the button', () => {
  for (const github of [
    'https://github.com/lexibase/rdx',
    'http://localhost:3000',
  ])
    assert.equal(
      resolveConfig({ site: { name: 'Docs' }, navbar: { github } }).navbar
        .github,
      github
    )
  for (const github of [
    '#',
    '/repo',
    '//example.com',
    'javascript:alert(1)',
    'https://',
    'https://user:secret@example.com',
    '',
  ])
    assert.throws(
      () => resolveConfig({ site: { name: 'Docs' }, navbar: { github } }),
      /navbar\.github/
    )
})

test('every RDX 7 option is reported once, with its new place', () => {
  assert.throws(
    () =>
      resolveConfig({
        description: 'Docs',
        lang: 'pt-BR',
        basePath: '/tool',
        TOC: true,
        search: true,
        editPage: { baseUrl: 'https://example.com/edit' },
        syntaxHighlighting: { themes: { dark: 'nord' } },
        theme: { defaultTheme: 'dark' },
        homepage: { enabled: true, component: () => null },
        metadata: {
          applicationName: 'Docs',
          metadataBase: 'https://example.com',
          icons: {},
        },
        navbar: {
          title: 'Docs',
          actions: {
            showToggleMode: true,
            github: { visible: true, url: '#' },
          },
        },
      }),
    ({ name, message }) => {
      assert.equal(name, 'RdxConfigError')
      for (const line of [
        'description -> site.description',
        'lang -> site.lang',
        'basePath -> site.basePath',
        'TOC -> docs.toc',
        'search -> docs.search',
        'editPage.baseUrl -> docs.editLink',
        'syntaxHighlighting.themes -> docs.code.themes',
        'theme.defaultTheme -> theme',
        'homepage.enabled -> homepage: true',
        'homepage.component -> removed',
        'metadata.applicationName -> site.name',
        'metadata.metadataBase -> site.url',
        'metadata.icons -> seo.icons',
        'navbar.actions.github -> navbar.github',
        'navbar.actions.showToggleMode -> navbar.themeToggle',
      ])
        assert.ok(message.includes(`\n  ${line}`), line)
      return true
    }
  )
  for (const [input, line] of [
    [{ editPage: false }, 'editPage -> docs.editLink'],
    [{ theme: {} }, 'theme -> remove'],
    [{ metadata: null }, 'metadata -> site and seo'],
    [{ navbar: { actions: {} } }, 'navbar.actions -> navbar.github'],
    [{ title: 'Docs' }, 'title -> site.name'],
  ])
    assert.throws(
      () => resolveConfig({ site: { name: 'Docs' }, ...input }),
      (error) => error.message.includes(line)
    )
})

test('navbar logo components are preserved without executing them', () => {
  const Logo = () => {
    throw new Error('must not execute during validation')
  }
  const site = { name: 'Docs' }
  assert.equal(
    resolveConfig({ site, navbar: { logo: Logo } }).navbar.logo,
    Logo
  )
  assert.throws(
    () =>
      resolveConfig({
        site,
        navbar: {
          logo: { $$typeof: Symbol.for('react.transitional.element') },
        },
      }),
    /navbar.logo/
  )
})

test('plain projects ignore versions.json and always read live content from docs/', async (t) => {
  const rootDir = await fixture(t)
  await mkdir(path.join(rootDir, 'content'), { recursive: true })
  await writeFile(
    path.join(rootDir, 'content/ignored.mdx'),
    'Not live documentation'
  )
  await writeFile(path.join(rootDir, 'versions.json'), 'not even json')
  const project = await createRdxProject(
    { site: { name: 'Docs' } },
    { rootDir, command: 'prepare' }
  )
  assert.deepEqual(getProjectDocsPaths(project), ['guides/intro'])
  assert.equal(project.sources[0].docsDir, 'docs')
  assert.equal(
    resolveDocsRoute(project, ['guides', 'intro']).document.content.trim(),
    'Live documentation'
  )
  assert.equal(
    await readFile(path.join(rootDir, 'versions.json'), 'utf8'),
    'not even json'
  )
  assert.equal(project.commands.length, 0)
  assert.equal(project.sources.length, 1)
  assert.deepEqual(project.runtimeFiles, [])
})

test('plugins declare project-relative runtime files without needing to add a content source', async (t) => {
  const rootDir = await fixture(t)
  const plugin = (runtimeFiles) => ({
    name: 'files',
    apiVersion: 1,
    setup: () => ({ runtimeFiles }),
  })
  const project = await createRdxProject(
    {
      site: { name: 'Files' },
      plugins: [plugin(['meta/manifest.json', 'meta/manifest.json'])],
    },
    { rootDir }
  )
  assert.deepEqual(project.runtimeFiles, [path.join('meta', 'manifest.json')])
  for (const runtimeFiles of [
    'manifest.json',
    [null],
    ['../outside.json'],
    ['.'],
    [rootDir],
  ]) {
    await assert.rejects(
      createRdxProject(
        {
          site: { name: 'Files' },
          plugins: [plugin(runtimeFiles)],
        },
        { rootDir }
      ),
      /runtimeFiles/
    )
  }
})

test('plugin hooks run in order and contribute generic content sources', async (t) => {
  const rootDir = await fixture(t)
  const calls = []
  await mkdir(path.join(rootDir, 'translated/guides'), { recursive: true })
  await writeFile(
    path.join(rootDir, 'translated/guides/intro.mdx'),
    'Translated documentation'
  )
  const project = await createRdxProject(
    {
      site: { name: 'Docs' },
      plugins: [
        {
          name: 'first',
          apiVersion: 1,
          setup: async (context) => {
            calls.push(context.command)
            return {
              sources: [
                {
                  id: 'translation',
                  label: 'Portuguese',
                  docsDir: 'translated',
                  routePrefix: 'pt',
                },
              ],
            }
          },
        },
        {
          name: 'second',
          apiVersion: 1,
          setup: () => {
            calls.push('second')
          },
        },
      ],
    },
    { rootDir, command: 'build' }
  )
  assert.deepEqual(calls, ['build', 'second'])
  assert.deepEqual(getProjectDocsPaths(project), [
    'guides/intro',
    'pt/guides/intro',
  ])
  assert.equal(
    resolveDocsRoute(project, ['pt', 'guides', 'intro']).document.content,
    'Translated documentation'
  )
  assert.equal(resolveDocsRoute(project, ['..', 'secret']).document, null)
})

test('plugin routes cannot hide live documentation categories', async (t) => {
  const rootDir = await fixture(t)
  await assert.rejects(
    createRdxProject(
      {
        site: { name: 'Docs' },
        plugins: [
          {
            name: 'conflicting',
            apiVersion: 1,
            setup: () => ({
              sources: [
                {
                  id: 'conflict',
                  label: 'Conflict',
                  docsDir: 'translated',
                  routePrefix: 'guides',
                },
              ],
            }),
          },
        ],
      },
      { rootDir, command: 'prepare' }
    ),
    /conflicts with live documentation/
  )
})

test('duplicate plugins, unsupported APIs, reserved commands, unsafe paths and sources fail', async (t) => {
  const rootDir = await fixture(t)
  const plugin = { name: 'fixture', apiVersion: 1 }
  for (const plugins of [
    [plugin, plugin],
    [{ ...plugin, apiVersion: 2 }],
    [
      {
        ...plugin,
        commands: [{ name: 'build', description: 'reserved', run() {} }],
      },
    ],
    [
      {
        ...plugin,
        commands: [{ name: 'add', description: 'reserved', run() {} }],
      },
    ],
    [
      {
        ...plugin,
        setup: () => ({
          sources: [
            {
              id: 'current',
              label: 'Duplicate',
              docsDir: 'content',
              routePrefix: 'duplicate',
            },
          ],
        }),
      },
    ],
    [
      {
        ...plugin,
        setup: () => ({
          sources: [
            {
              id: 'unsafe',
              label: 'Unsafe',
              docsDir: '../secret',
              routePrefix: 'safe',
            },
          ],
        }),
      },
    ],
  ])
    await assert.rejects(
      createRdxProject({ site: { name: 'Docs' }, plugins }, { rootDir }),
      /Invalid rdx.config.ts/
    )
  await assert.rejects(
    createRdxProject({ site: { name: 'Docs' }, docsDir: '..' }, { rootDir }),
    /docsDir/
  )
})

test('plugin route prefixes cannot hide a live Markdown page', async (t) => {
  const rootDir = await fixture(t)
  await writeFile(path.join(rootDir, 'docs/published.md'), '# Live page')
  await assert.rejects(
    createRdxProject(
      {
        site: { name: 'Docs' },
        plugins: [
          {
            name: 'fixture',
            apiVersion: 1,
            setup: () => ({
              sources: [
                {
                  id: 'published',
                  label: 'Published',
                  docsDir: 'snapshot',
                  routePrefix: 'published',
                },
              ],
            }),
          },
        ],
      },
      { rootDir }
    ),
    /conflicts with live documentation/
  )
})

test('navbar logos accept public image URLs or React components and reject invalid paths', () => {
  for (const logo of [
    '/logo.png',
    '/images/logo.svg',
    '/images/brand%20mark.webp?v=2',
    '/logo.avif',
  ])
    assert.equal(
      resolveConfig({ site: { name: 'Docs' }, navbar: { logo } }).navbar.logo,
      logo
    )
  for (const logo of [
    '',
    '/',
    '//example.com/logo.png',
    'https://example.com/logo.png',
    './logo.png',
    'logo.svg',
    '/images/logo.png\n',
    '/\\example.com/logo.png',
    null,
    { src: '/logo.png' },
  ])
    assert.throws(
      () =>
        resolveConfig({
          site: { name: 'Docs' },
          navbar: { logo },
        }),
      /navbar.logo/
    )
})
