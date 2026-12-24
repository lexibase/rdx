import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createJiti } from 'jiti'
import { createRdxProject, getLocalizedProject } from '@lexibase/rdx-core'
import { prepareProjectRoutes } from '../bin/locale-routes.mjs'

const jiti = createJiti(import.meta.url, { moduleCache: false, fsCache: false })
const { getDocumentMetadata } = await jiti.import('../src/runtime/metadata.ts')
const { getSearchResponse } = await jiti.import('../src/runtime/search.ts')
const { getRdxSitemap } = await jiti.import('../src/runtime/indexing.ts')
const { getLlmIndexResponse, getMarkdownResponse } = await jiti.import(
  '../src/runtime/markdown.ts'
)

async function fixture(t) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rdx-locale-runtime-'))
  t.after(() => fs.rmSync(rootDir, { recursive: true, force: true }))
  const write = (name, value) => {
    fs.mkdirSync(path.dirname(path.join(rootDir, name)), { recursive: true })
    fs.writeFileSync(path.join(rootDir, name), value)
  }
  write('docs/intro.mdx', '---\ntitle: Introduction\n---\nOriginalIntroMarker')
  write(
    'docs/install.mdx',
    '---\ntitle: Installation\n---\nOriginalInstallMarker'
  )
  write(
    'locale/ptbr/docs/intro.mdx',
    '---\ntitle: Introdução\n---\nTranslatedIntroMarker'
  )
  const project = await createRdxProject(
    {
      metadata: {
        applicationName: 'Docs',
        metadataBase: 'https://docs.example.test',
      },
      search: true,
      lang: 'en',
      plugins: [
        {
          name: 'localization-fixture',
          apiVersion: 1,
          setup() {
            return {
              localization: {
                locales: [
                  { code: 'en', label: 'English' },
                  { code: 'pt-BR', label: 'Português', folder: 'ptbr' },
                ],
              },
            }
          },
        },
      ],
    },
    { rootDir }
  )
  return { project, write }
}

test('localized Markdown links to its own index and excludes fallback copies', async (t) => {
  const { project } = await fixture(t)
  const pt = getLocalizedProject(project, 'pt-br')
  const index = await getLlmIndexResponse(pt).text()
  assert.match(index, /\/rdx-markdown\/pt-br\/docs\/intro\.md/)
  assert.doesNotMatch(index, /install\.md|\/en\/docs/)
  const markdown = await getMarkdownResponse(project, [
    'pt-br',
    'docs',
    'intro.md',
  ]).text()
  assert.match(
    markdown,
    /docs_index: "https:\/\/docs\.example\.test\/pt-br\/docs\/llms\.txt"/
  )
  assert.match(markdown, /TranslatedIntroMarker/)
  assert.equal(
    getMarkdownResponse(project, ['pt-br', 'docs', 'install.md']).status,
    404
  )
  assert.match(
    await getLlmIndexResponse(project).text(),
    /\/rdx-markdown\/en\/docs\/intro\.md/
  )
})

test('search indexes only authored content for the selected locale', async (t) => {
  const { project } = await fixture(t)
  const pt = getLocalizedProject(project, 'pt-br')
  const response = getSearchResponse(pt, '_')
  const text = await response.text()
  assert.match(text, /TranslatedIntroMarker/)
  assert.match(text, /\/pt-br\/docs\/intro/)
  assert.doesNotMatch(text, /OriginalInstallMarker|OriginalIntroMarker/)
})

test('fallback metadata is noindex and canonical to the original; alternates and sitemap describe actual translations', async (t) => {
  const { project } = await fixture(t)
  const pt = getLocalizedProject(project, 'pt-br')
  const fallback = getDocumentMetadata({ project: pt, slug: ['install'] })
  assert.equal(fallback.title, 'Installation')
  assert.deepEqual(fallback.robots, { index: false, follow: true })
  assert.equal(
    fallback.alternates.canonical,
    'https://docs.example.test/en/docs/install'
  )
  assert.equal(fallback.alternates.languages, undefined)
  const translated = getDocumentMetadata({ project: pt, slug: ['intro'] })
  assert.equal(translated.title, 'Introdução')
  assert.equal(
    translated.alternates.languages['pt-BR'],
    'https://docs.example.test/pt-br/docs/intro'
  )
  assert.deepEqual(
    new Set(getRdxSitemap(project).map((entry) => entry.url)),
    new Set([
      'https://docs.example.test/en/docs/intro',
      'https://docs.example.test/en/docs/install',
      'https://docs.example.test/pt-br/docs/intro',
    ])
  )
})

test('localized root layouts are repeatable, use server-side language and are removed when the plugin is disabled', async (t) => {
  const { project, write } = await fixture(t)
  const runtime = path.join(project.rootDir, '.rdx')
  const template = new URL('../templates/runtime', import.meta.url)
  const { fileURLToPath } = await import('node:url')
  const appTemplate = fileURLToPath(template)
  for (let attempt = 0; attempt < 2; attempt++) {
    fs.cpSync(appTemplate, runtime, { recursive: true })
    await prepareProjectRoutes(project, runtime, appTemplate)
    assert.equal(fs.existsSync(path.join(runtime, 'app/layout.tsx')), false)
    const layout = fs.readFileSync(
      path.join(runtime, 'app/(rdx-locales)/[locale]/layout.tsx'),
      'utf8'
    )
    assert.match(layout, /getLocalizedProject/)
    assert.match(layout, /RdxLayout/)
    assert.match(
      fs.readFileSync(
        path.join(runtime, 'app/(rdx-locales)/[locale]/page.tsx'),
        'utf8'
      ),
      /<HomePage project=\{getLocalizedProject\(project, locale\)\}/
    )
    assert.match(
      fs.readFileSync(
        path.join(runtime, 'app/(rdx-locales)/[locale]/docs/llms.txt/route.ts'),
        'utf8'
      ),
      /getLlmIndexResponse\(getLocalizedProject/
    )
    assert.match(
      fs.readFileSync(
        path.join(runtime, 'app/(rdx-default)/layout.tsx'),
        'utf8'
      ),
      /from '..\/..\/rdx-project'/
    )
  }
  write('rdx.css', '/* user owned */')
  write('public/docs/llms.txt', '# Curated index')
  fs.cpSync(appTemplate, runtime, { recursive: true })
  await prepareProjectRoutes(
    { ...project, localization: undefined },
    runtime,
    appTemplate
  )
  assert.equal(fs.existsSync(path.join(runtime, 'app/layout.tsx')), true)
  assert.equal(
    fs.existsSync(path.join(runtime, 'app/docs/llms.txt/route.ts')),
    false
  )
  assert.equal(
    fs.readFileSync(path.join(project.rootDir, 'public/docs/llms.txt'), 'utf8'),
    '# Curated index'
  )
  assert.equal(
    fs.existsSync(path.join(runtime, 'app/(rdx-locales)/[locale]/layout.tsx')),
    false
  )
  assert.equal(
    fs.existsSync(path.join(runtime, 'app/(rdx-locales)/[locale]/page.tsx')),
    false
  )
  assert.equal(
    fs.readFileSync(path.join(project.rootDir, 'rdx.css'), 'utf8'),
    '/* user owned */'
  )
})

test('each edition gets its own documentation routes, and old ones are removed', async (t) => {
  const { project } = await fixture(t)
  const { fileURLToPath } = await import('node:url')
  const template = fileURLToPath(
    new URL('../templates/runtime', import.meta.url)
  )
  const runtime = path.join(project.rootDir, '.rdx')
  const exists = (file) => fs.existsSync(path.join(runtime, 'app', file))
  const edition = (id, extra) => ({
    ...project.sources[0],
    id,
    routePrefix: id,
    ...extra,
  })
  const plain = (...editions) => ({
    ...project,
    localization: undefined,
    sources: [project.sources[0], ...editions],
  })
  // A runtime prepared before 7.5 served every edition from one route.
  fs.mkdirSync(path.join(runtime, 'app/docs/[[...slug]]'), { recursive: true })
  fs.writeFileSync(path.join(runtime, 'app/docs/[[...slug]]/page.tsx'), '')
  fs.cpSync(template, runtime, { recursive: true })
  await prepareProjectRoutes(
    plain(edition('1.0.0'), edition('0.9.0', { redirectTo: '1.0.0' })),
    runtime,
    template
  )
  assert.equal(exists('docs/[[...slug]]/page.tsx'), false)
  assert.equal(exists('docs/(rdx-live)/layout.tsx'), true)
  assert.equal(exists('docs/(rdx-editions)/1.0.0/layout.tsx'), true)
  assert.equal(exists('docs/(rdx-editions)/1.0.0/[[...slug]]/page.tsx'), true)
  assert.equal(exists('docs/(rdx-editions)/0.9.0/layout.tsx'), false)

  await prepareProjectRoutes(plain(edition('2.0.0')), runtime, template)
  assert.equal(exists('docs/(rdx-editions)/1.0.0/layout.tsx'), false)
  assert.equal(exists('docs/(rdx-editions)/2.0.0/layout.tsx'), true)

  await prepareProjectRoutes(
    { ...project, sources: [project.sources[0], edition('2.0.0')] },
    runtime,
    template
  )
  const localized = '(rdx-locales)/[locale]/docs'
  assert.equal(exists('docs/(rdx-editions)'), false)
  assert.equal(exists('docs/(rdx-live)/layout.tsx'), false)
  assert.equal(exists(`${localized}/(rdx-live)/layout.tsx`), true)
  assert.equal(exists(`${localized}/(rdx-editions)/2.0.0/layout.tsx`), true)
})

test('Markdown translations feed localized search, metadata and sitemap using the same slug', async (t) => {
  const { project, write } = await fixture(t)
  write('docs/markdown.mdx', '---\ntitle: Original\n---\nOriginal marker')
  write(
    'locale/ptbr/docs/markdown.md',
    '---\ntitle: Traduzido\ndescription: Descrição\n---\n## Literal {value}\n\nTranslatedMarkdownMarker'
  )
  const pt = getLocalizedProject(project, 'pt-br')
  const metadata = getDocumentMetadata({ project: pt, slug: ['markdown'] })
  assert.equal(metadata.title, 'Traduzido')
  assert.equal(metadata.description, 'Descrição')
  assert.equal(
    metadata.alternates.languages.en,
    'https://docs.example.test/en/docs/markdown'
  )
  assert.ok(
    getRdxSitemap(project).some(
      (entry) => entry.url === 'https://docs.example.test/pt-br/docs/markdown'
    )
  )
  const search = await getSearchResponse(pt, '_').json()
  assert.ok(
    search.entries.some(
      (entry) =>
        entry.href === '/pt-br/docs/markdown#literal-value' &&
        entry.text.includes('TranslatedMarkdownMarker')
    )
  )
  assert.doesNotMatch(JSON.stringify(search), /sourcePath/)
})
