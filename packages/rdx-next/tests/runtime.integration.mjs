import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { spawn, spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  symlink,
  unlink,
  rm,
} from 'node:fs/promises'
import { createServer } from 'node:net'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { verifyMermaid } from './helpers/mermaid-browser.mjs'
import { verifyMobileSidebarMotion } from './helpers/mobile-sidebar-browser.mjs'
import { verifyCodePreviewMotion } from './helpers/code-preview-browser.mjs'
import { verifyMobilePageTransitions } from './helpers/page-transition-browser.mjs'
import { verifyMobilePageSwipe } from './helpers/page-swipe-browser.mjs'
import { verifyHighlighting } from './helpers/highlighting-browser.mjs'
import { verifyKeyboardShortcuts } from './helpers/keyboard-browser.mjs'
import { verifySkipLink } from './helpers/skip-link-browser.mjs'
import { verifySidebarReflow } from './helpers/sidebar-reflow-browser.mjs'
import { verifyPersistentNavigation } from './helpers/persistent-navigation-browser.mjs'
import { verifyPageWidth } from './helpers/page-width-browser.mjs'
import {
  analyticsScript,
  verifyAnalyticsScript,
  verifyVercelAnalytics,
} from './helpers/analytics-browser.mjs'
import { codeWrapPage, verifyCodeWrap } from './helpers/code-wrap-browser.mjs'
import { verifyTableWrapping } from './helpers/table-wrap-browser.mjs'
import {
  stepsListPage,
  verifySteps,
  verifyStepsList,
} from './helpers/steps-browser.mjs'
import {
  counter,
  projectComponentsPage,
  verifyProjectComponents,
} from './helpers/project-components-browser.mjs'
import { launchBrowser } from './helpers/browser.mjs'

const packageRoot = fileURLToPath(new URL('../', import.meta.url))
const require = createRequire(path.join(packageRoot, 'package.json'))
const cli = path.join(packageRoot, 'bin/rdx.mjs')
const nextCli = require.resolve('next/dist/bin/next')

async function assertPublicFile(base, url, expected, contentType) {
  const response = await fetch(`${base}${url}`)
  assert.equal(response.status, 200, `Expected public asset ${url}`)
  if (contentType)
    assert.match(response.headers.get('content-type') ?? '', contentType)
  assert.deepEqual(
    Buffer.from(await response.arrayBuffer()),
    Buffer.from(expected)
  )
}

async function command(cwd, entry, args) {
  const child = spawn(process.execPath, [entry, ...args], { cwd })
  let output = ''
  child.stdout.on('data', (data) => {
    output += data
  })
  child.stderr.on('data', (data) => {
    output += data
  })
  const timer = setTimeout(() => stop(child), 180_000)
  try {
    const code = await new Promise((resolve, reject) => {
      child.on('error', reject)
      child.on('exit', resolve)
    })
    assert.equal(code, 0, output)
  } finally {
    clearTimeout(timer)
  }
}

function stop(child) {
  if (child.exitCode !== null) return
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'])
  } else child.kill('SIGTERM')
}

async function server(rootDir, mode) {
  const socket = createServer()
  await new Promise((resolve) => socket.listen(0, '127.0.0.1', resolve))
  const port = socket.address().port
  await new Promise((resolve) => socket.close(resolve))
  const child = spawn(
    process.execPath,
    [nextCli, mode, path.join(rootDir, '.rdx'), '--port', String(port)],
    { cwd: rootDir }
  )
  let output = ''
  child.stdout.on('data', (data) => {
    output += data
  })
  child.stderr.on('data', (data) => {
    output += data
  })
  const base = `http://localhost:${port}`
  try {
    const deadline = Date.now() + 120_000
    while (Date.now() < deadline) {
      assert.equal(child.exitCode, null, output)
      try {
        await fetch(`${base}/docs/init/intro`, {
          signal: AbortSignal.timeout(15_000),
        })
        return { base, close: () => stop(child), logs: () => output }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
    }
    throw new Error(`Server did not start: ${output}`)
  } catch (error) {
    stop(child)
    throw error
  }
}

test(
  'generated site: opt-in homepage, navbar version links, fallback, snapshots and production',
  { timeout: 360_000 },
  async (t) => {
    // Keep the linked packages and fixture inside the same Turbopack root.
    const rootDir = await mkdtemp(path.join(packageRoot, '.runtime-test-'))
    let running
    t.after(async () => {
      running?.close()
      // Unlink junctions before removing the disposable fixture.
      for (const destination of links) await rm(destination, { force: true })
      // Windows may hold files briefly after the server process exits.
      await rm(rootDir, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 300,
      })
    })
    const links = []
    async function link(name, target) {
      const destination = path.join(rootDir, 'node_modules', name)
      await mkdir(path.dirname(destination), { recursive: true })
      await symlink(
        target,
        destination,
        process.platform === 'win32' ? 'junction' : 'dir'
      )
      links.push(destination)
    }
    for (const name of [
      'next',
      'react',
      'react-dom',
      'typescript',
      '@types/node',
      '@types/react',
      '@types/react-dom',
    ])
      await link(name, path.dirname(require.resolve(`${name}/package.json`)))
    for (const [name, folder] of [
      ['rdx', 'rdx'],
      ['rdx-next', 'rdx-next'],
      ['rdx-core', 'rdx-core'],
      ['rdx-types', 'rdx-types'],
      ['rdx-ui', 'rdx-ui'],
      ['rdx-versioning', 'rdx-plugin-versioning'],
    ])
      await link(`@lexibase/${name}`, path.resolve(packageRoot, '..', folder))
    await writeFile(
      path.join(rootDir, 'package.json'),
      JSON.stringify({
        name: 'rdx-layout-fixture',
        private: true,
        type: 'module',
      })
    )
    await mkdir(path.join(rootDir, 'docs/init'), { recursive: true })
    const publicRoot = path.join(rootDir, 'public')
    const asset =
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="32"><rect width="64" height="32" fill="green"/></svg>'
    const changedAsset = asset.replace('green', 'orange')
    await mkdir(path.join(publicRoot, 'images'), { recursive: true })
    await mkdir(path.join(publicRoot, 'downloads'), { recursive: true })
    await writeFile(path.join(publicRoot, 'images/public logo.svg'), asset)
    await writeFile(
      path.join(publicRoot, 'downloads/manual.txt'),
      'Original download'
    )
    const favicon = Buffer.from([0, 0, 1, 0])
    const downloadableCode =
      'const value: number = "download, not application code"\n'
    await writeFile(
      path.join(publicRoot, 'downloads/example.ts'),
      downloadableCode
    )
    await writeFile(path.join(publicRoot, 'favicon.ico'), favicon)
    await writeFile(
      path.join(rootDir, 'docs/init/intro.mdx'),
      '---\ntitle: Introduction\nlink_position: 1\n---\nOriginal snapshot body\n\n![Public asset](/images/public%20logo.svg)\n\n## Details\n\nSnapshot details.'
    )
    await writeFile(
      // The root catalog renames a folder-derived category in every edition.
      path.join(rootDir, '_labels.json'),
      JSON.stringify({ categories: { Init: 'Initial setup' } })
    )
    await writeFile(
      path.join(rootDir, 'docs/init/plain.md'),
      '---\ntitle: Plain Markdown\n---\n## Literal {value}\n\nMarkdownProductionMarker\n\n> [!TIP] Markdown callout\n> Press :kbd[Enter].\n\n:::tabs\n### pnpm\npnpm dev\n### npm\nnpm run dev\n:::\n\n[Introduction](intro.mdx#details)'
    )
    const configPath = path.join(rootDir, 'rdx.config.ts')
    await writeFile(
      path.join(rootDir, 'docs/init/keyboard.mdx'),
      await readFile(
        new URL('./fixtures/keyboard.mdx', import.meta.url),
        'utf8'
      )
    )
    await writeFile(
      path.join(rootDir, 'docs/init/mermaid.mdx'),
      await readFile(new URL('./fixtures/mermaid.mdx', import.meta.url), 'utf8')
    )
    await writeFile(
      path.join(rootDir, 'docs/init/highlighting.mdx'),
      await readFile(
        new URL('./fixtures/highlighting.mdx', import.meta.url),
        'utf8'
      )
    )
    await writeFile(
      path.join(rootDir, 'docs/init/short-end.mdx'),
      '---\ntitle: Short ending\n---\n## Start\n\n' +
        'Long documentation content before the final section.\n\n'.repeat(35) +
        '```ts\nconst test = true\n```\n\n## Final short section\n\nJust one sentence.\n'
    )
    await writeFile(
      path.join(rootDir, 'docs/init/toc.mdx'),
      '---\ntitle: Contents\n---\n## First section\n\n' +
        'A paragraph to make the documentation scroll.\n\n'.repeat(35) +
        '### Nested section\n\nNested text.\n\n## Last section\n\n' +
        'More text at the end of the documentation.\n\n'.repeat(35)
    )
    await writeFile(
      path.join(rootDir, 'docs/init/links.mdx'),
      '---\ntitle: Links\nlink_position: 20\n---\n## Links\n\n[Original page](./intro.mdx?from=links#details)\n\n[Cross category](../reference/target.mdx#configuration)\n\n[External](https://example.com/guide.mdx)\n\n[Download](/downloads/manual.txt)\n'
    )
    await mkdir(path.join(rootDir, 'docs/reference'), { recursive: true })
    await writeFile(
      path.join(rootDir, 'docs/reference/target.mdx'),
      '---\ntitle: Target\n---\n## Configuration\n\nA linked page.\n\n## Configuration\n\nDuplicate heading.\n'
    )
    await writeFile(
      path.join(rootDir, 'docs/init/quotes.md'),
      (
        await readFile(
          new URL(
            '../../create-rdx/templates/default/docs/02-examples/markdown.md',
            import.meta.url
          ),
          'utf8'
        )
      )
        .replace('order: 1', 'order: 10')
        // The template links to its own first category; this fixture uses init.
        .replace('/docs/getting-started/intro', '/docs/init/intro')
    )
    await writeFile(
      path.join(rootDir, 'docs/init/tabs.mdx'),
      await readFile(new URL('./fixtures/tabs.mdx', import.meta.url), 'utf8')
    )
    await writeFile(
      path.join(rootDir, 'docs/init/accordion.mdx'),
      (
        await readFile(
          new URL(
            '../../create-rdx/templates/default/docs/02-examples/accordion.mdx',
            import.meta.url
          ),
          'utf8'
        )
      ).replace(
        // A link inside an open answer exercises keyboard focus order.
        'and each file becomes a page.',
        'and each file becomes a page. Read the [introduction](./intro.mdx).'
      ) +
        // A second group checks that opening one item closes the previous one.
        '\n\n:::accordion\n\n### Build for production\n\nRun the production build.\n\n### Check the production site\n\nOpen the built site.\n\n:::\n'
    )
    const copySample =
      '  const message = \'<tag> & "RDX"\';\n\tconsole.log(message)\n'
    await writeFile(
      path.join(rootDir, 'docs/init/code.mdx'),
      '---\ntitle: Code\n---\nInline `example`.\n\n```ts\n' +
        copySample +
        '```\n\n```\nSecond block\n```\n'
    )
    await writeFile(
      path.join(rootDir, 'docs/init/components.mdx'),
      (await readFile(
        new URL(
          '../../create-rdx/templates/default/docs/02-examples/callouts.mdx',
          import.meta.url
        ),
        'utf8'
      )) +
        '\n\n| Setting | What it does |\n| --- | --- |\n| `atlas.diagnostics.enabledSeverities` | ' +
        'Chooses which problems Atlas reports while you edit, from errors ' +
        'that stop a build to hints about style, so the editor shows only ' +
        'what your team wants to fix before reviewing a change. |\n' +
        '| `atlas.format` | Formats files when you save them. |\n' +
        // Steps comes before the wide table and code block, which the mobile
        // checks expect to be the last ones on the page.
        '\n:::steps\n\n### Short step\n\nOne line.\n\n```text\nStep code\n```\n\n### Tall step\n\n' +
        'A paragraph that makes this step tall.\n\n'.repeat(40) +
        ':::\n' +
        '\n\n| Wide column | Status |\n| --- | --- |\n| ' +
        'LongTableValue'.repeat(30) +
        ' | Ready |\n\n```text\n' +
        'LongCodeValue'.repeat(60) +
        '\n```\n'
    )
    const starter = await readFile(
      new URL(
        '../../create-rdx/templates/default/rdx.config.ts',
        import.meta.url
      ),
      'utf8'
    )
    const withoutSearch = starter.replace(
      '  site: {',
      '  docs: { search: false },\n  site: {'
    )
    assert.notEqual(withoutSearch, starter)
    await writeFile(configPath, withoutSearch)
    await command(rootDir, cli, ['prepare'])
    running = await server(rootDir, 'dev')
    const redirect = await fetch(running.base, { redirect: 'manual' })
    assert.equal(redirect.status, 307, running.logs())
    assert.equal(redirect.headers.get('location'), '/docs')
    const plain = await (await fetch(`${running.base}/docs/init/intro`)).text()
    assert.doesNotMatch(plain, /data-rdx-search-trigger/)
    assert.equal((await fetch(`${running.base}/rdx-search/_`)).status, 404)
    assert.doesNotMatch(plain, /data-rdx-version-trigger/)
    assert.match(plain, /data-rdx-navbar/)
    assert.match(plain, />Docs</)
    assert.match(plain, /data-rdx-sidebar/)
    // _labels.json renames the "Init" folder category in the sidebar.
    assert.match(plain, />Initial setup</)
    assert.doesNotMatch(plain, />Init</)
    assert.match(plain, /Mode Toggle/)
    const components = await (
      await fetch(`${running.base}/docs/init/components`)
    ).text()
    assert.match(components, /data-rdx-callout="warning"/)
    assert.match(components, /data-slot="mdx-table-scroll"/)
    const brokenPage = path.join(rootDir, 'docs/init/broken.mdx')
    await writeFile(brokenPage, '[Missing destination](./does-not-exist.mdx)')
    const brokenResponse = await fetch(`${running.base}/docs/init/broken`)
    assert.equal(brokenResponse.status, 500)
    assert.match(running.logs(), /Invalid document link/)
    await unlink(brokenPage)
    // The starter has no repository yet, so the GitHub button stays hidden.
    assert.doesNotMatch(plain, /aria-label="GitHub"/)
    await assertPublicFile(
      running.base,
      '/downloads/example.ts',
      downloadableCode
    )
    assert.match(plain, /alt="Public asset"/)
    await assertPublicFile(
      running.base,
      '/images/public%20logo.svg',
      asset,
      /image\/svg\+xml/
    )
    await assertPublicFile(
      running.base,
      '/downloads/manual.txt',
      'Original download',
      /text\/plain/
    )
    await assertPublicFile(running.base, '/favicon.ico', favicon, /image\//)
    assert.equal(
      (await fetch(`${running.base}/public/images/public%20logo.svg`)).status,
      404
    )
    assert.equal((await fetch(`${running.base}/rdx.config.ts`)).status, 404)
    await writeFile(
      path.join(publicRoot, 'images/public logo.svg'),
      changedAsset
    )
    await assertPublicFile(
      running.base,
      '/images/public%20logo.svg',
      changedAsset
    )
    await writeFile(
      path.join(publicRoot, 'downloads/new file.txt'),
      'Added while dev is running'
    )
    await assertPublicFile(
      running.base,
      '/downloads/new%20file.txt',
      'Added while dev is running'
    )
    await unlink(path.join(publicRoot, 'downloads/manual.txt'))
    assert.equal(
      (await fetch(`${running.base}/downloads/manual.txt`)).status,
      404
    )
    await writeFile(
      path.join(publicRoot, 'downloads/manual.txt'),
      'Updated download'
    )
    running.close()
    running = undefined

    await writeFile(
      configPath,
      `export default { site: { name: 'Fixture docs' }, homepage: true }`
    )
    await command(rootDir, cli, ['prepare'])
    running = await server(rootDir, 'dev')
    // Without components/home.tsx, development keeps serving the docs.
    const withoutHome = await fetch(running.base)
    assert.match(withoutHome.url, /\/docs$/)
    const documentation = await withoutHome.text()
    assert.match(documentation, /viewBox="0 0 681 606"/)
    assert.doesNotMatch(documentation, /data-rdx-version-trigger/)
    assert.match(documentation, /data-rdx-search-trigger/)
    const devIndex = await (await fetch(`${running.base}/rdx-search/_`)).json()
    assert.equal(devIndex.schemaVersion, 1)
    const liveProbe = path.join(rootDir, 'docs/init/search-probe.mdx')
    await writeFile(
      liveProbe,
      '---\ntitle: Search probe\n---\nFirstSearchMarker'
    )
    assert.match(
      JSON.stringify(
        await (await fetch(`${running.base}/rdx-search/_`)).json()
      ),
      /FirstSearchMarker/
    )
    await writeFile(
      liveProbe,
      '---\ntitle: Search probe\n---\nSecondSearchMarker'
    )
    const editedIndex = JSON.stringify(
      await (await fetch(`${running.base}/rdx-search/_`)).json()
    )
    assert.match(editedIndex, /SecondSearchMarker/)
    assert.doesNotMatch(editedIndex, /FirstSearchMarker/)
    await rm(liveProbe)
    assert.doesNotMatch(
      JSON.stringify(
        await (await fetch(`${running.base}/rdx-search/_`)).json()
      ),
      /SecondSearchMarker/
    )
    running.close()
    running = undefined

    await mkdir(path.join(rootDir, 'components'), { recursive: true })
    await writeFile(
      path.join(rootDir, 'components/home.tsx'),
      `import { Home } from '@lexibase/rdx/ui/components/home'
export default function MyHome({ docsHref }: { docsHref: string }) {
  return <Home title="RDX" buttons={[{ label: 'Docs', href: docsHref }]} />
}
`
    )
    await writeFile(
      configPath,
      `import { versioning } from '@lexibase/rdx-versioning'
export default { site: { name: 'RDX' }, homepage: true, navbar: { title: '', themeToggle: true, github: 'https://github.com/lexibase/rdx' }, analytics: { script: '/stats.js', attributes: { 'data-website-id': 'atlas' } }, plugins: [versioning()] }`
    )
    await writeFile(path.join(rootDir, 'public/stats.js'), analyticsScript)
    await mkdir(path.join(rootDir, 'lib'), { recursive: true })
    for (const [name, content] of [
      ['components/mdx.tsx', "export { Counter } from './counter'\n"],
      ['components/counter.tsx', counter('red')],
      ['components/counter.css', '.counter-frame { border-top: 2px solid; }\n'],
      ['lib/edition.ts', "export const edition = 'published'\n"],
      ['docs/init/project-components.mdx', projectComponentsPage],
    ])
      await writeFile(path.join(rootDir, name), content)
    await command(rootDir, cli, ['prepare'])
    await command(rootDir, cli, ['version', '1.0.0'])
    await command(rootDir, cli, ['version', '2.0.0'])
    await command(rootDir, cli, ['version', '2.1.0'])
    // The registry can be a client file; published editions must not change.
    for (const [name, content] of [
      ['components/mdx.tsx', counter('blue')],
      ['components/counter.css', '.counter-frame { border-top: 4px solid; }\n'],
      ['lib/edition.ts', "export const edition = 'live'\n"],
    ])
      await writeFile(path.join(rootDir, name), content)
    await rm(path.join(rootDir, 'components/counter.tsx'))
    await writeFile(
      path.join(rootDir, 'docs/init/intro.mdx'),
      '---\ntitle: Introduction\nlink_position: 1\n---\nChanged live body\n\n## Details\n\nLive details.'
    )
    await writeFile(
      path.join(rootDir, 'docs/init/new.mdx'),
      '---\ntitle: New page\n---\nOnly in current'
    )
    await writeFile(
      path.join(rootDir, 'docs/reference/wrapping.mdx'),
      codeWrapPage
    )
    await writeFile(
      path.join(rootDir, 'docs/reference/steps-list.mdx'),
      stepsListPage
    )
    await writeFile(
      path.join(rootDir, 'versions.json'),
      JSON.stringify({
        active: ['2.1.0'],
        archived: ['1.0.0'],
        redirects: { '2.0.0': '2.1.0' },
      })
    )
    await command(rootDir, nextCli, ['build', path.join(rootDir, '.rdx')])
    running = await server(rootDir, 'start')
    const home = await fetch(running.base)
    const currentSearch = await (
      await fetch(`${running.base}/rdx-search/_`)
    ).json()
    const archivedSearch = await (
      await fetch(`${running.base}/rdx-search/1.0.0`)
    ).json()
    assert.match(JSON.stringify(currentSearch), /Changed live body/)
    assert.doesNotMatch(JSON.stringify(currentSearch), /Original snapshot body/)
    assert.match(JSON.stringify(archivedSearch), /Original snapshot body/)
    assert.doesNotMatch(
      JSON.stringify(archivedSearch),
      /Changed live body|sourcePath|frontmatter/
    )
    assert.ok(
      archivedSearch.entries.every((entry) =>
        entry.href.startsWith('/docs/1.0.0/')
      )
    )
    assert.equal(
      (await fetch(`${running.base}/rdx-search/missing`)).status,
      404
    )
    assert.equal(home.status, 200)
    const homeHtml = await home.text()
    assert.match(homeHtml, /data-rdx-home/)
    assert.match(
      homeHtml,
      /<a\b(?=[^>]*aria-label="GitHub")(?=[^>]*href="https:\/\/github\.com\/lexibase\/rdx")[^>]*>/
    )
    await assertPublicFile(
      running.base,
      '/downloads/example.ts',
      downloadableCode
    )
    await assertPublicFile(
      running.base,
      '/images/public%20logo.svg',
      changedAsset,
      /image\/svg\+xml/
    )
    await assertPublicFile(
      running.base,
      '/downloads/manual.txt',
      'Updated download',
      /text\/plain/
    )
    await assertPublicFile(running.base, '/favicon.ico', favicon, /image\//)
    for (const prefix of ['', '/2.1.0', '/1.0.0']) {
      const response = await fetch(`${running.base}/docs${prefix}/init/plain`)
      assert.equal(response.status, 200)
      const markdown = await response.text()
      assert.match(markdown, /id="literal-value"/)
      assert.match(markdown, /Literal \{value\}/)
      assert.match(markdown, /data-rdx-callout="tip"/)
      assert.match(markdown, /role="tablist"/)
      assert.ok(markdown.includes(`href="/docs${prefix}/init/intro#details"`))
    }
    assert.ok(
      currentSearch.entries.some(
        (entry) =>
          entry.href === '/docs/init/plain#literal-value' &&
          entry.text.includes('MarkdownProductionMarker')
      )
    )
    const live = await (await fetch(`${running.base}/docs/init/intro`)).text()
    const productionComponents = await (
      await fetch(`${running.base}/docs/init/components`)
    ).text()
    assert.match(productionComponents, /data-rdx-callout="danger"/)
    assert.match(productionComponents, /data-slot="mdx-table-scroll"/)
    assert.match(live, /Changed live body/)
    assert.match(live, /data-rdx-version-trigger/)
    assert.match(live, /Version 1.0.0/)
    assert.doesNotMatch(
      live.match(/<aside[\s\S]*?<\/aside>/)?.[0] ?? '',
      /data-rdx-version-trigger/
    )
    const archived = await (
      await fetch(`${running.base}/docs/1.0.0/init/intro`)
    ).text()
    assert.match(archived, /Original snapshot body/)
    assert.doesNotMatch(archived, /Changed live body/)
    assert.match(archived, /Documentation version: Version 1.0.0/)
    assert.match(archived, />Archived edition</)
    const historical = await fetch(`${running.base}/docs/2.0.0/init/intro`, {
      redirect: 'manual',
    })
    assert.equal(historical.status, 308)
    assert.equal(historical.headers.get('location'), '/docs/2.1.0/init/intro')
    assert.equal((await fetch(`${running.base}/rdx-search/2.0.0`)).status, 404)
    for (const prefix of ['', '/2.1.0', '/1.0.0']) {
      const linked = await (
        await fetch(`${running.base}/docs${prefix}/init/links`)
      ).text()
      assert.match(
        linked,
        new RegExp(`href="/docs${prefix}/init/intro\\?from=links#details"`)
      )
      assert.match(
        linked,
        new RegExp(`href="/docs${prefix}/reference/target#configuration"`)
      )
      assert.match(linked, /href="https:\/\/example.com\/guide.mdx"/)
      assert.match(linked, /href="\/downloads\/manual.txt"/)
    }
    const added = await (await fetch(`${running.base}/docs/init/new`)).text()
    assert.match(added, /Only in current/)
    assert.equal(
      (await fetch(`${running.base}/docs/9.9.9/init/intro`)).status,
      404
    )
    assert.equal(
      (await fetch(`${running.base}/docs/1.0.0/init/new`)).status,
      404
    )
    assert.equal(
      JSON.parse(await readFile(path.join(rootDir, 'versions.json')))
        .archived[0],
      '1.0.0'
    )

    // Browser QA runs on Playwright's Chromium; see helpers/browser.mjs.
    const browser = await launchBrowser()
    if (browser) {
      try {
        const page = await browser.newPage({
          viewport: { width: 1872, height: 955 },
          colorScheme: 'dark',
        })
        const errors = []
        page.on('pageerror', (error) => errors.push(error.message))
        await page.addInitScript(() => localStorage.setItem('theme', 'dark'))
        let indexRequests = 0
        page.on('request', (request) => {
          if (new URL(request.url()).pathname.startsWith('/rdx-search/'))
            indexRequests++
        })
        await page.goto(`${running.base}/docs/init/intro`)
        const searchTrigger = page.getByRole('button', {
          name: 'Search documentation',
          exact: true,
        })
        await searchTrigger.waitFor()
        await page.waitForTimeout(200)
        assert.equal(
          indexRequests,
          0,
          'The index must not download before opening search'
        )
        await page.keyboard.press('Control+k')
        const searchDialog = page.getByRole('dialog', {
          name: 'Search documentation',
          exact: true,
        })
        const searchInput = searchDialog.getByRole('combobox', {
          name: 'Search documentation',
          exact: true,
        })
        await searchInput.waitFor()
        await searchInput.fill('changed live')
        await searchDialog.getByRole('option').first().waitFor()
        assert.ok(indexRequests > 0)
        assert.equal(
          await searchInput.evaluate(
            (element) => element === document.activeElement
          ),
          true
        )
        await searchInput.fill('not-a-real-search-result-zzzz')
        await searchDialog
          .getByText('No results found.', { exact: true })
          .waitFor()
        await searchInput.fill('configuration')
        await searchDialog.getByRole('option').first().waitFor()
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
        await searchDialog.waitFor({ state: 'hidden' })
        await page.waitForURL(/\/docs\/reference\/target#configuration/)
        await page.goto(`${running.base}/docs/1.0.0/init/intro`)
        await searchTrigger.click()
        await searchInput.waitFor()
        await searchInput.fill('changed live')
        await searchDialog
          .getByText('No results found.', { exact: true })
          .waitFor()
        await searchInput.fill('original snapshot')
        await searchDialog.getByRole('option').first().waitFor()
        await page.keyboard.press('Escape')
        await searchDialog.waitFor({ state: 'hidden' })
        await searchTrigger.focus()
        await page.keyboard.press('Meta+k')
        await searchInput.waitFor()
        await page.keyboard.press('Escape')
        await searchDialog.waitFor({ state: 'hidden' })
        assert.equal(
          await searchTrigger.evaluate(
            (element) => element === document.activeElement
          ),
          true
        )
        await page.setViewportSize({ width: 390, height: 844 })
        await searchTrigger.click()
        await searchInput.waitFor()
        const searchBounds = await searchDialog.boundingBox()
        assert.ok(
          searchBounds.x >= 0 && searchBounds.x + searchBounds.width <= 390
        )
        await page.keyboard.press('Escape')
        await searchDialog.waitFor({ state: 'hidden' })
        await page.setViewportSize({ width: 1872, height: 955 })
        const unavailable = await browser.newPage()
        let rejectedSearch = false
        await unavailable.route('**/rdx-search/_', (route) => {
          if (!rejectedSearch) {
            rejectedSearch = true
            return route.abort()
          }
          return route.continue()
        })
        await unavailable.goto(`${running.base}/docs/init/intro`)
        await unavailable
          .getByRole('button', { name: 'Search documentation', exact: true })
          .click()
        const failedSearch = unavailable.getByRole('dialog', {
          name: 'Search documentation',
          exact: true,
        })
        await failedSearch
          .getByRole('button', { name: 'Try again', exact: true })
          .click()
        await failedSearch
          .getByRole('combobox', { name: 'Search documentation', exact: true })
          .fill('changed live')
        await failedSearch.getByRole('option').first().waitFor()
        await unavailable.close()
        await page.goto(`${running.base}/docs/init/short-end`)
        const shortToc = page.getByRole('navigation', {
          name: 'On this page',
          exact: true,
        })
        await shortToc
          .getByRole('link', { name: 'Final short section', exact: true })
          .click()
        await page.waitForFunction(() => {
          const root = document.querySelector('[data-rdx-docs-scroll]')
          return root.scrollHeight - root.clientHeight - root.scrollTop < 2
        })
        await shortToc
          .locator('a[href="#final-short-section"][aria-current="location"]')
          .waitFor()
        assert.equal(await shortToc.isVisible(), true)
        assert.equal(
          await page.locator('[data-rdx-docs-scroll]').evaluate((root) => {
            let ancestor = root.parentElement
            while (ancestor) {
              if (ancestor.scrollTop !== 0) return false
              ancestor = ancestor.parentElement
            }
            return root.getBoundingClientRect().top >= 0
          }),
          true,
          'Fragment navigation must never scroll hidden layout ancestors'
        )
        await page.goto(`${running.base}/docs/init/toc`)
        // The TOC stays on the page: no trigger to hover or click.
        const tocNav = page.getByRole('navigation', {
          name: 'On this page',
          exact: true,
        })
        await tocNav.waitFor()
        assert.equal(
          await page.getByRole('button', { name: 'On this page' }).count(),
          0
        )
        assert.deepEqual(await tocNav.getByRole('link').allTextContents(), [
          'First section',
          'Nested section',
          'Last section',
        ])
        assert.equal(
          await tocNav.locator('[aria-current="location"]').textContent(),
          'First section'
        )
        const nested = tocNav.getByRole('link', {
          name: 'Nested section',
          exact: true,
        })
        assert.equal(
          await nested.evaluate(
            (element) => getComputedStyle(element).paddingLeft
          ),
          '24px'
        )
        const tocProgress = page.locator('[data-rdx-toc-progress]')
        const progressHeight = () =>
          tocProgress.evaluate((element) =>
            Number(element.getAttribute('data-rdx-toc-progress'))
          )
        const nestedTop = await nested.evaluate((element) => element.offsetTop)
        assert.ok(
          (await progressHeight()) <= nestedTop,
          'At the top, the progress line must not pass the first section'
        )
        // RDX enables smooth scrolling and must land on the section; whether
        // Chromium animates it varies by platform, so frames are not sampled.
        const tocScroller = page.locator('[data-rdx-docs-scroll]').first()
        assert.equal(
          await tocScroller.evaluate(
            (element) => getComputedStyle(element).scrollBehavior
          ),
          'smooth'
        )
        await tocNav
          .getByRole('link', { name: 'Last section', exact: true })
          .click()
        await page.waitForURL('**/docs/init/toc#last-section')
        await page.waitForFunction(
          () =>
            Math.abs(
              document.getElementById('last-section').getBoundingClientRect()
                .top -
                document
                  .getElementById('rdx-main')
                  .parentElement.parentElement.parentElement.getBoundingClientRect()
                  .top
            ) < 120
        )
        await tocNav
          .locator('a[href="#last-section"][aria-current="location"]')
          .waitFor()
        assert.equal(
          await tocNav.locator('[aria-current="location"]').textContent(),
          'Last section'
        )
        const lastTop = await tocNav
          .getByRole('link', { name: 'Last section', exact: true })
          .evaluate((element) => element.offsetTop)
        await page.waitForFunction(
          (top) =>
            Number(
              document
                .querySelector('[data-rdx-toc-progress]')
                .getAttribute('data-rdx-toc-progress')
            ) >= top,
          lastTop
        )
        await page.emulateMedia({ reducedMotion: 'reduce' })
        assert.equal(
          await tocScroller.evaluate(
            (element) => getComputedStyle(element).scrollBehavior
          ),
          'auto'
        )
        await tocNav
          .getByRole('link', { name: 'First section', exact: true })
          .click()
        await page.waitForURL('**/docs/init/toc#first-section')
        await tocNav
          .locator('a[href="#first-section"][aria-current="location"]')
          .waitFor()
        assert.ok(
          (await progressHeight()) < lastTop,
          'Scrolling back up must shorten the progress line'
        )
        await page.emulateMedia({ reducedMotion: 'no-preference' })
        await page.setViewportSize({ width: 390, height: 844 })
        assert.equal(await tocNav.isVisible(), false)
        await page.setViewportSize({ width: 1872, height: 955 })
        await page.goto(`${running.base}/docs/init/intro`)
        await page
          .getByRole('heading', { name: 'Details', exact: true })
          .waitFor()
        assert.equal(
          await page.locator('[data-rdx-toc]').count(),
          0,
          'One heading does not need a TOC'
        )
        // Opening a page low in a long tree must show its sidebar link.
        await page.setViewportSize({ width: 1440, height: 320 })
        const lastDocument = await page
          .locator('[data-rdx-sidebar] a')
          .last()
          .getAttribute('href')
        await page.goto(`${running.base}${lastDocument}`)
        await page.locator('[data-rdx-sidebar] [aria-current="page"]').waitFor()
        assert.deepEqual(
          await page.locator('[data-rdx-sidebar]').evaluate((sidebar) => {
            const link = sidebar
              .querySelector('[aria-current="page"]')
              .getBoundingClientRect()
            const box = sidebar.getBoundingClientRect()
            return {
              overflows: sidebar.scrollHeight > sidebar.clientHeight,
              visible: link.top >= box.top && link.bottom <= box.bottom,
            }
          }),
          { overflows: true, visible: true },
          'The sidebar must scroll to the current page'
        )
        await page.setViewportSize({ width: 1872, height: 955 })
        await page.goto(`${running.base}/docs/1.0.0/init/links`)
        const crossCategoryLink = page.getByRole('link', {
          name: 'Cross category',
          exact: true,
        })
        await crossCategoryLink.click()
        await page.waitForURL(
          `${running.base}/docs/1.0.0/reference/target#configuration`
        )
        await page.locator('#configuration').waitFor()
        assert.equal(await page.locator('#configuration-1').count(), 1)
        await tocNav.waitFor()
        assert.deepEqual(
          await tocNav
            .getByRole('link')
            .evaluateAll((links) =>
              links.map((link) => link.getAttribute('href'))
            ),
          ['#configuration', '#configuration-1']
        )
        await page.goto(`${running.base}/docs/init/quotes`)
        const quote = page.locator('blockquote').first()
        await quote.waitFor()
        assert.equal(
          await quote.evaluate((element) =>
            element.hasAttribute('data-rdx-blockquote')
          ),
          true
        )
        assert.equal(
          await quote.locator('strong').innerText(),
          'formatted text'
        )
        assert.equal(
          await quote.getByRole('link').getAttribute('href'),
          '/docs/init/intro'
        )
        const tableRegion = page
          .locator('[data-slot="mdx-table-scroll"]')
          .first()
        const wideTable = page.locator('[data-slot="mdx-table-scroll"]').nth(1)
        assert.equal(await wideTable.locator('th').count(), 5)
        assert.equal(await wideTable.locator('tbody > tr').count(), 4)
        for (const row of await wideTable.locator('tbody > tr').all())
          assert.equal(await row.locator('td').count(), 5)
        assert.equal(
          await wideTable
            .locator('th')
            .nth(2)
            .evaluate((element) => getComputedStyle(element).textAlign),
          'center'
        )
        assert.equal(
          await wideTable.locator('th').last().innerText(),
          'Example'
        )
        const tableColors = await tableRegion
          .locator('tbody > tr')
          .evaluateAll((rows) =>
            rows.map((row) => getComputedStyle(row).backgroundColor)
          )
        assert.equal(tableColors.length, 4)
        assert.equal(tableColors[0], tableColors[1])
        assert.equal(tableColors[0], tableColors[2])
        assert.equal(tableColors[1], tableColors[3])
        for (const selector of ['thead tr', 'tbody tr:first-child']) {
          const borders = await tableRegion
            .locator(`${selector} > *`)
            .evaluateAll((cells) =>
              cells.map((cell) =>
                parseFloat(getComputedStyle(cell).borderRightWidth)
              )
            )
          assert.ok(borders.every((width) => width === 0))
          assert.equal(borders.at(-1), 0)
        }
        assert.ok(
          await tableRegion.evaluate(
            (element) =>
              parseFloat(getComputedStyle(element).borderTopLeftRadius) === 0
          )
        )
        assert.equal(
          await tableRegion
            .locator('th')
            .last()
            .evaluate((element) => getComputedStyle(element).textAlign),
          'right'
        )
        if (process.env.RDX_THEME_SCREENSHOTS) {
          await mkdir(process.env.RDX_THEME_SCREENSHOTS, { recursive: true })
          for (const theme of ['dark', 'light']) {
            await page.evaluate(
              (theme) =>
                document.documentElement.classList.toggle(
                  'dark',
                  theme === 'dark'
                ),
              theme
            )
            await quote.screenshot({
              path: path.join(
                process.env.RDX_THEME_SCREENSHOTS,
                `blockquote-${theme}.png`
              ),
              animations: 'disabled',
            })
            await tableRegion.screenshot({
              path: path.join(
                process.env.RDX_THEME_SCREENSHOTS,
                `table-${theme}.png`
              ),
              animations: 'disabled',
            })
            await wideTable.screenshot({
              path: path.join(
                process.env.RDX_THEME_SCREENSHOTS,
                `five-columns-${theme}.png`
              ),
              animations: 'disabled',
            })
          }
          await page.evaluate(() =>
            document.documentElement.classList.add('dark')
          )
        }
        await page.setViewportSize({ width: 390, height: 844 })
        assert.ok(
          await wideTable.evaluate(
            (element) => element.scrollWidth > element.clientWidth
          )
        )
        // Cells wrap like prose; the table scrolls only when it still needs
        // more room than the page, as with five columns on a phone.
        assert.ok(
          await wideTable
            .locator('tbody tr:first-child td')
            .evaluateAll((cells) =>
              cells.every(
                (cell) => getComputedStyle(cell).whiteSpace === 'normal'
              )
            )
        )
        await wideTable.focus()
        await page.keyboard.press('ArrowRight')
        await page.waitForFunction(
          () =>
            document.querySelectorAll('[data-slot="mdx-table-scroll"]')[1]
              .scrollLeft > 0
        )
        if (process.env.RDX_THEME_SCREENSHOTS)
          await wideTable.screenshot({
            path: path.join(
              process.env.RDX_THEME_SCREENSHOTS,
              'five-columns-mobile.png'
            ),
            animations: 'disabled',
          })
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth
          ),
          true
        )
        if (process.env.RDX_THEME_SCREENSHOTS)
          await quote.screenshot({
            path: path.join(
              process.env.RDX_THEME_SCREENSHOTS,
              'blockquote-mobile.png'
            ),
            animations: 'disabled',
          })
        await page.setViewportSize({ width: 1872, height: 955 })
        if (process.env.RDX_THEME_SCREENSHOTS) {
          await page.setViewportSize({ width: 390, height: 844 })
          await tableRegion.screenshot({
            path: path.join(
              process.env.RDX_THEME_SCREENSHOTS,
              'table-mobile.png'
            ),
            animations: 'disabled',
          })
          await page.setViewportSize({ width: 1872, height: 955 })
        }
        await page
          .context()
          .grantPermissions(['clipboard-read', 'clipboard-write'], {
            origin: running.base,
          })
        await page.goto(`${running.base}/docs/init/accordion`)
        await page.evaluate(() => {
          window.accordionAnimations = []
          document.addEventListener('animationstart', (event) => {
            if (!event.target.matches('[data-slot="accordion-content"]')) return
            const animation = event.target
              .getAnimations()
              .find((item) => item.animationName === event.animationName)
            window.accordionAnimations.push({
              name: event.animationName,
              heights:
                animation?.effect.getKeyframes().map((frame) => frame.height) ??
                [],
            })
          })
        })
        const accordion = page.locator('[data-slot="accordion"]').first()
        const question = accordion.getByRole('button', {
          name: 'Where do I write my documentation?',
        })
        const preview = accordion.getByRole('button', {
          name: 'How do I preview my changes?',
        })
        assert.equal(await question.getAttribute('aria-expanded'), 'false')
        await question.focus()
        await page.keyboard.press('Enter')
        const answer = accordion.getByRole('region', {
          name: 'Where do I write my documentation?',
        })
        await answer.waitFor()
        assert.equal(
          await question.getAttribute('aria-controls'),
          await answer.getAttribute('id')
        )
        assert.equal(
          await answer.getAttribute('aria-labelledby'),
          await question.getAttribute('id')
        )
        assert.equal(
          await question.evaluate((element) => element.parentElement.tagName),
          'H3'
        )
        assert.match(await answer.innerText(), /folder becomes a category/)
        await page.keyboard.press('Tab')
        assert.equal(
          await answer
            .getByRole('link', { name: 'introduction' })
            .evaluate((element) => element === document.activeElement),
          true
        )
        await page.keyboard.press('Tab')
        assert.equal(
          await preview.evaluate(
            (element) => element === document.activeElement
          ),
          true
        )
        await page.keyboard.press('Space')
        const previewPanel = accordion.getByRole('region', {
          name: 'How do I preview my changes?',
        })
        await previewPanel.waitFor()
        await answer.waitFor({ state: 'hidden' })
        const accordionAnimations = await page.evaluate(
          () => window.accordionAnimations
        )
        assert.ok(
          accordionAnimations.some(
            (animation) => animation.name === 'accordion-up'
          )
        )
        const opening = accordionAnimations.find(
          (animation) => animation.name === 'accordion-down'
        )
        assert.ok(opening)
        assert.equal(opening.heights[0], '0px')
        assert.ok(Number.parseFloat(opening.heights.at(-1)) > 0)
        assert.equal(await question.getAttribute('aria-expanded'), 'false')
        // Package manager commands are plain tab text, copied by the tab action.
        await previewPanel
          .getByRole('button', { name: 'Copy active tab' })
          .click()
        await page.waitForFunction(async () =>
          (await navigator.clipboard.readText()).includes('pnpm dev')
        )
        assert.equal(
          (await page.evaluate(() => navigator.clipboard.readText())).trim(),
          'pnpm dev'
        )
        assert.equal(
          await previewPanel
            .getByRole('note', { name: 'Live updates' })
            .isVisible(),
          true
        )
        const multiple = page.locator('[data-slot="accordion"]').nth(1)
        await multiple
          .getByRole('button', { name: 'Build for production' })
          .click()
        await multiple
          .getByRole('button', { name: 'Check the production site' })
          .click()
        await multiple
          .getByRole('region', { name: 'Build for production' })
          .waitFor({ state: 'hidden' })
        await multiple
          .getByRole('region', { name: 'Check the production site' })
          .waitFor()
        await preview.focus()
        await page.keyboard.press('Enter')
        await previewPanel.waitFor({ state: 'hidden' })
        await preview.click()
        await previewPanel.waitFor()
        await page.emulateMedia({ reducedMotion: 'reduce' })
        assert.equal(
          await previewPanel.evaluate(
            (element) => getComputedStyle(element).animationName
          ),
          'none'
        )
        await preview.click()
        await previewPanel.waitFor({ state: 'hidden' })
        await preview.click()
        await previewPanel.waitFor()
        await page.emulateMedia({ reducedMotion: 'no-preference' })
        await page.setViewportSize({ width: 390, height: 844 })
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth
          ),
          true
        )
        if (process.env.RDX_THEME_SCREENSHOTS) {
          await mkdir(process.env.RDX_THEME_SCREENSHOTS, { recursive: true })
          for (const theme of ['dark', 'light']) {
            await page.evaluate(
              (value) =>
                document.documentElement.classList.toggle(
                  'dark',
                  value === 'dark'
                ),
              theme
            )
            await accordion.screenshot({
              path: path.join(
                process.env.RDX_THEME_SCREENSHOTS,
                `accordion-${theme}-mobile.png`
              ),
              animations: 'disabled',
            })
          }
        }
        await page.setViewportSize({ width: 1872, height: 955 })
        await page.goto(`${running.base}/docs/init/tabs`)
        const managers = page.getByRole('tablist', { name: 'Package manager' })
        const environments = page.getByRole('tablist', { name: 'Environment' })
        const npmTab = managers.getByRole('tab', { name: 'npm', exact: true })
        const pnpmTab = managers.getByRole('tab', { name: 'pnpm', exact: true })
        const yarnTab = managers.getByRole('tab', { name: 'yarn', exact: true })
        const selectedValue = (tab) => tab.getAttribute('aria-selected')
        assert.equal(await selectedValue(pnpmTab), 'true')
        await page
          .getByRole('tabpanel', { name: 'pnpm', exact: true })
          .waitFor()
        await pnpmTab.focus()
        await page.keyboard.press('ArrowRight')
        assert.equal(
          await yarnTab.evaluate(
            (element) => element === document.activeElement
          ),
          true
        )
        assert.equal(await selectedValue(pnpmTab), 'true')
        await page.keyboard.press('Enter')
        await page
          .getByRole('tabpanel', { name: 'yarn', exact: true })
          .waitFor()
        await page.keyboard.press('Home')
        assert.equal(
          await npmTab.evaluate(
            (element) => element === document.activeElement
          ),
          true
        )
        await page.keyboard.press('Space')
        const npmPanel = page.getByRole('tabpanel', {
          name: 'npm',
          exact: true,
        })
        await npmPanel.waitFor()
        assert.ok(
          (await npmPanel.locator('[data-rdx-code-block]').boundingBox())
            .height <= 96,
          'Highlighting must not enlarge a single-line code block'
        )
        const panelId = await npmPanel.getAttribute('id')
        assert.equal(await npmTab.getAttribute('aria-controls'), panelId)
        assert.equal(
          await npmPanel.getAttribute('aria-labelledby'),
          await npmTab.getAttribute('id')
        )
        await page.keyboard.press('Tab')
        const copyTab = page
          .locator('[data-slot="tabs"]')
          .first()
          .getByRole('button', { name: 'Copy active tab' })
        assert.equal(
          await copyTab.evaluate(
            (element) => element === document.activeElement
          ),
          true
        )
        await page.keyboard.press('Enter')
        await page.waitForFunction(
          () =>
            document
              .querySelector('[aria-label="Copy active tab"]')
              ?.getAttribute('data-status') === 'copied'
        )
        assert.equal(
          (await page.evaluate(() => navigator.clipboard.readText())).replace(
            /\r\n/g,
            '\n'
          ),
          'Install dependencies with npm:\n\nnpm install'
        )
        assert.equal(await copyTab.innerText(), '')
        await page.keyboard.press('Tab')
        assert.equal(
          await npmPanel.evaluate(
            (element) => element === document.activeElement
          ),
          true
        )
        await npmPanel.getByRole('button', { name: 'Copy code' }).click()
        await npmPanel
          .locator('button[aria-label="Copy code"][data-status="copied"]')
          .waitFor()
        assert.equal(
          (await page.evaluate(() => navigator.clipboard.readText())).replace(
            /\r\n/g,
            '\n'
          ),
          'npm install\n'
        )
        assert.equal(
          await selectedValue(
            environments.getByRole('tab', { name: 'Development', exact: true })
          ),
          'true'
        )
        await environments
          .getByRole('tab', { name: 'Production', exact: true })
          .focus()
        await page.keyboard.press('End')
        assert.equal(
          await environments
            .getByRole('tab', { name: 'Preview (soon)', exact: true })
            .evaluate((element) => element === document.activeElement),
          true
        )
        assert.equal(
          await environments
            .getByRole('tab', { name: 'Preview (soon)', exact: true })
            .isDisabled(),
          true
        )
        await page.keyboard.press('Enter')
        assert.equal(
          await selectedValue(
            environments.getByRole('tab', { name: 'Development', exact: true })
          ),
          'true'
        )
        await page.keyboard.press('ArrowLeft')
        await page.keyboard.press('Space')
        await page
          .getByRole('tabpanel', { name: 'Production', exact: true })
          .waitFor()
        const environmentCopy = page
          .locator('[data-slot="tabs"]')
          .nth(1)
          .getByRole('button', { name: 'Copy active tab' })
        await environmentCopy.click()
        await page.waitForFunction(async () =>
          (await navigator.clipboard.readText()).includes('Run pnpm build.')
        )
        const environmentText = await page.evaluate(() =>
          navigator.clipboard.readText()
        )
        assert.match(environmentText, /Run pnpm start/)
        assert.doesNotMatch(
          environmentText,
          /install|Live updates|Development|Production/
        )
        assert.equal(await selectedValue(npmTab), 'true')
        if (process.env.RDX_THEME_SCREENSHOTS) {
          for (const theme of ['dark', 'light']) {
            await page.evaluate(
              (value) =>
                document.documentElement.classList.toggle(
                  'dark',
                  value === 'dark'
                ),
              theme
            )
            await page
              .locator('[data-slot="tabs"]')
              .first()
              .screenshot({
                path: path.join(
                  process.env.RDX_THEME_SCREENSHOTS,
                  `tabs-${theme}-desktop.png`
                ),
                animations: 'disabled',
              })
          }
        }
        await page.setViewportSize({ width: 390, height: 844 })
        await page.evaluate(() => {
          for (const tab of document.querySelectorAll(
            '[data-slot="tabs-trigger"]'
          )) {
            tab.textContent += ' — long label'
          }
        })
        assert.equal(
          await managers.evaluate(
            (element) => element.scrollWidth > element.clientWidth
          ),
          true
        )
        await managers.getByRole('tab').first().focus()
        await page.keyboard.press('End')
        await page.keyboard.press('Enter')
        await page.getByRole('tabpanel', { name: /yarn/ }).waitFor()
        await copyTab.click()
        await page.waitForFunction(async () =>
          (await navigator.clipboard.readText()).includes('yarn install')
        )
        const copiedTab = (
          await page.evaluate(() => navigator.clipboard.readText())
        ).replace(/\r\n/g, '\n')
        assert.equal(
          copiedTab,
          'Install dependencies with yarn:\n\nyarn install'
        )
        const copyBounds = await copyTab.boundingBox()
        assert.ok(copyBounds.x >= 0 && copyBounds.x + copyBounds.width <= 390)
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth
          ),
          true
        )
        if (process.env.RDX_THEME_SCREENSHOTS) {
          for (const theme of ['dark', 'light']) {
            await page.evaluate(
              (value) =>
                document.documentElement.classList.toggle(
                  'dark',
                  value === 'dark'
                ),
              theme
            )
            await page
              .locator('[data-slot="tabs"]')
              .first()
              .screenshot({
                path: path.join(
                  process.env.RDX_THEME_SCREENSHOTS,
                  `tabs-${theme}-mobile.png`
                ),
                animations: 'disabled',
              })
          }
        }
        await page.setViewportSize({ width: 1872, height: 955 })
        await page.goto(`${running.base}/docs/init/code`)
        const blocks = page.locator('[data-rdx-code-block]')
        assert.equal(await blocks.count(), 2)
        const tokens = blocks
          .first()
          .locator('pre.shiki code span[style*="--shiki-light"]')
        assert.ok((await tokens.count()) > 3)
        const colors = {}
        for (const theme of ['light', 'dark']) {
          await page.evaluate(
            (value) =>
              document.documentElement.classList.toggle(
                'dark',
                value === 'dark'
              ),
            theme
          )
          colors[theme] = await tokens.evaluateAll((elements) => [
            ...new Set(
              elements.map((element) => getComputedStyle(element).color)
            ),
          ])
          assert.ok(
            colors[theme].length >= 3,
            `${theme}: tokens should have distinct colors`
          )
        }
        assert.notDeepEqual(colors.light, colors.dark)
        assert.equal(
          await blocks
            .first()
            .locator('pre')
            .evaluate((element) => element.style.backgroundColor),
          ''
        )
        const codeMetrics = await blocks
          .nth(1)
          .locator('pre')
          .evaluate((element) => {
            const style = getComputedStyle(element)
            return {
              padding: style.padding,
              fontSize: style.fontSize,
              lineHeight: style.lineHeight,
            }
          })
        assert.equal(await blocks.nth(1).getAttribute('data-size'), 'sm')
        assert.ok(Number.parseFloat(codeMetrics.fontSize) <= 13)
        assert.ok(Number.parseFloat(codeMetrics.lineHeight) <= 24)
        assert.ok(
          codeMetrics.padding
            .split(' ')
            .every((value) => Number.parseFloat(value) <= 12)
        )
        assert.ok(
          (await blocks.nth(1).boundingBox()).height <= 96,
          'A single-line code block should remain compact'
        )
        // Wrapping starts off, and its action is available on every screen.
        assert.equal(
          await blocks
            .first()
            .getByRole('button', { name: 'Wrap lines', exact: true })
            .isVisible(),
          true
        )
        await page.setViewportSize({ width: 390, height: 844 })
        const wrap = blocks
          .first()
          .getByRole('button', { name: 'Wrap lines', exact: true })
        assert.equal(await wrap.getAttribute('aria-pressed'), 'false')
        await wrap.focus()
        await page.keyboard.press('Enter')
        await page.waitForFunction(
          () =>
            document
              .querySelector('[data-rdx-code-block] pre')
              ?.getAttribute('data-wrap') === 'true'
        )
        assert.equal(await wrap.getAttribute('aria-pressed'), 'true')
        assert.equal(
          await blocks
            .nth(1)
            .getByRole('button', { name: 'Wrap lines', exact: true })
            .getAttribute('aria-pressed'),
          'true',
          'One wrap action applies to every block'
        )
        const copy = blocks.first().getByRole('button', { name: 'Copy code' })
        await copy.focus()
        await page.keyboard.press('Enter')
        await page.waitForFunction(
          () =>
            document
              .querySelector(
                '[data-rdx-code-block] [data-slot=code-block-copy-button]'
              )
              ?.getAttribute('data-status') === 'copied'
        )
        assert.equal(
          (await page.evaluate(() => navigator.clipboard.readText())).replace(
            /\r\n/g,
            '\n'
          ),
          copySample
        )
        await blocks.nth(1).getByRole('button', { name: 'Copy code' }).click()
        await blocks.nth(1).locator('button[data-status="copied"]').waitFor()
        assert.equal(await copy.innerText(), '')
        assert.equal(await copy.getAttribute('title'), 'Copied!')
        assert.equal(
          (await page.evaluate(() => navigator.clipboard.readText())).replace(
            /\r\n/g,
            '\n'
          ),
          'Second block\n'
        )
        assert.equal(
          await blocks.first().locator('pre').textContent(),
          copySample
        )
        await wrap.click()
        assert.equal(await wrap.getAttribute('aria-pressed'), 'false')
        assert.equal(
          await blocks.first().locator('pre').getAttribute('data-wrap'),
          null
        )
        assert.equal(await page.locator('p [data-rdx-code-block]').count(), 0)
        await page.setViewportSize({ width: 1872, height: 955 })
        await blocks.first().locator('button[data-status="idle"]').waitFor()
        if (process.env.RDX_THEME_SCREENSHOTS) {
          await mkdir(process.env.RDX_THEME_SCREENSHOTS, { recursive: true })
          for (const theme of ['dark', 'light']) {
            await page.evaluate(
              (theme) =>
                document.documentElement.classList.toggle(
                  'dark',
                  theme === 'dark'
                ),
              theme
            )
            await page.screenshot({
              path: path.join(
                process.env.RDX_THEME_SCREENSHOTS,
                `code-${theme}.png`
              ),
              animations: 'disabled',
            })
          }
          await page.evaluate(() =>
            document.documentElement.classList.add('dark')
          )
          await page.setViewportSize({ width: 390, height: 844 })
          await page.screenshot({
            path: path.join(
              process.env.RDX_THEME_SCREENSHOTS,
              'code-mobile.png'
            ),
            animations: 'disabled',
          })
          await page.setViewportSize({ width: 1872, height: 955 })
        }
        assert.match(
          await blocks
            .first()
            .locator('pre')
            .evaluate((element) => getComputedStyle(element).fontFamily),
          /mono/i
        )
        const rejected = await browser.newPage()
        await rejected.setViewportSize({ width: 390, height: 844 })
        await rejected.addInitScript(() =>
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
              writeText: async () => {
                throw new DOMException('Permission denied', 'NotAllowedError')
              },
            },
          })
        )
        await rejected.goto(`${running.base}/docs/init/code`)
        const failed = rejected.locator('[data-rdx-code-block]').first()
        await failed.getByRole('button', { name: 'Copy code' }).click()
        await failed
          .getByRole('status')
          .filter({
            hasText: 'Could not copy. Select the code and copy it manually.',
          })
          .waitFor()
        assert.equal(
          await failed
            .getByRole('button', { name: 'Copy code', exact: true })
            .innerText(),
          ''
        )
        assert.equal(
          await failed
            .getByRole('button', { name: 'Copy code', exact: true })
            .getAttribute('data-status'),
          'error'
        )
        const retryBounds = await failed
          .getByRole('button', { name: 'Copy code', exact: true })
          .boundingBox()
        assert.ok(
          retryBounds &&
            retryBounds.x >= 0 &&
            retryBounds.x + retryBounds.width <= 390
        )
        await rejected.goto(`${running.base}/docs/init/tabs`)
        const rejectedCopyTab = rejected
          .locator('[data-slot="tabs"]')
          .first()
          .getByRole('button', { name: 'Copy active tab' })
        await rejectedCopyTab.click()
        await rejected.waitForFunction(
          () =>
            document
              .querySelector('[aria-label="Copy active tab"]')
              ?.getAttribute('data-status') === 'error'
        )
        assert.match(
          await rejectedCopyTab.getAttribute('title'),
          /Could not copy/
        )
        assert.equal(await rejectedCopyTab.innerText(), '')
        await rejected.close()
        await page.goto(`${running.base}/docs/init/components`)
        await page.getByRole('note', { name: 'Before updating' }).waitFor()
        // Every authored callout renders; examples inside code fences do not.
        const authoredCallouts = (
          await readFile(
            new URL(
              '../../create-rdx/templates/default/docs/02-examples/callouts.mdx',
              import.meta.url
            ),
            'utf8'
          )
        )
          .replace(/^```[^\n]*\n[\s\S]*?^```/gm, '')
          .match(/^> \[!/gm).length
        assert.equal(
          await page.locator('[data-rdx-callout]').count(),
          authoredCallouts
        )
        if (process.env.RDX_THEME_SCREENSHOTS) {
          await mkdir(process.env.RDX_THEME_SCREENSHOTS, { recursive: true })
          for (const theme of ['dark', 'light']) {
            await page.evaluate(
              (theme) =>
                document.documentElement.classList.toggle(
                  'dark',
                  theme === 'dark'
                ),
              theme
            )
            await page.screenshot({
              path: path.join(
                process.env.RDX_THEME_SCREENSHOTS,
                `callouts-${theme}.png`
              ),
              animations: 'disabled',
            })
          }
          await page.evaluate(() =>
            document.documentElement.classList.add('dark')
          )
        }
        await page.setViewportSize({ width: 390, height: 844 })
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth
          ),
          true
        )
        for (const selector of ['[data-slot="mdx-table-scroll"]', 'pre']) {
          const wide = page.locator(selector).last()
          assert.equal(
            await wide.evaluate(
              (element) => element.scrollWidth > element.clientWidth
            ),
            true,
            `Expected horizontal scrolling for ${selector}`
          )
          await wide.focus()
          await page.keyboard.press('ArrowRight')
          await page.waitForFunction(
            (selector) =>
              [...document.querySelectorAll(selector)].at(-1).scrollLeft > 0,
            selector
          )
        }
        const longBlock = page.locator('[data-rdx-code-block]').last()
        const longWrap = longBlock.getByRole('button', {
          name: 'Wrap lines',
          exact: true,
        })
        await longWrap.click()
        await longBlock.locator('pre[data-wrap="true"]').waitFor()
        const showMore = longBlock.getByRole('button', {
          name: 'Show more',
          exact: true,
        })
        await showMore.waitFor()
        await verifyCodePreviewMotion(page, longBlock)
        assert.equal(await showMore.getAttribute('aria-expanded'), 'false')
        assert.equal(
          await showMore.getAttribute('aria-controls'),
          await longBlock.locator('pre').getAttribute('id')
        )
        await showMore.focus()
        await page.keyboard.press('Enter')
        const showLess = longBlock.getByRole('button', {
          name: 'Show less',
          exact: true,
        })
        await showLess.waitFor()
        assert.equal(await showLess.getAttribute('aria-expanded'), 'true')
        await page.keyboard.press('Enter')
        await showMore.waitFor()
        assert.ok(
          await longBlock
            .locator('pre')
            .evaluate(
              (element) => element.scrollWidth <= element.clientWidth + 1
            )
        )
        await longBlock
          .getByRole('button', { name: 'Copy code', exact: true })
          .click()
        await longBlock.locator('button[data-status="copied"]').waitFor()
        assert.equal(
          (await page.evaluate(() => navigator.clipboard.readText())).replace(
            /\r\n/g,
            '\n'
          ),
          await longBlock.getAttribute('data-rdx-code-value')
        )
        await longWrap.click()
        assert.ok(
          await longBlock
            .locator('pre')
            .evaluate((element) => element.scrollWidth > element.clientWidth)
        )
        await page.setViewportSize({ width: 1872, height: 955 })
        await page.goto(running.base)
        await page
          .getByRole('button', { name: 'Documentation version: Current' })
          .click()
        await page.getByRole('menuitem', { name: 'Version 1.0.0' }).waitFor()
        if (process.env.RDX_THEME_SCREENSHOTS) {
          await mkdir(process.env.RDX_THEME_SCREENSHOTS, { recursive: true })
          await page.screenshot({
            animations: 'disabled',
            path: path.join(
              process.env.RDX_THEME_SCREENSHOTS,
              'homepage-dropdown.png'
            ),
          })
        }
        await page.keyboard.press('Escape')
        assert.equal(
          await page
            .getByRole('button', { name: 'Documentation version: Current' })
            .getAttribute('aria-expanded'),
          'false'
        )
        await page.goto(`${running.base}/docs/init/new`)
        await page
          .getByRole('button', { name: 'Documentation version: Current' })
          .click()
        await page.getByRole('menuitem', { name: 'Version 1.0.0' }).click()
        await page.waitForURL('**/docs/1.0.0/init/intro')
        assert.match(
          await page.locator('main').innerText(),
          /Original snapshot body/
        )
        assert.equal(
          await page
            .getByAltText('Public asset')
            .evaluate((image) => image.complete && image.naturalWidth > 0),
          true
        )
        await page.setViewportSize({ width: 390, height: 844 })
        const imageTrigger = page.getByRole('button', {
          name: 'Enlarge image: Public asset',
          exact: true,
        })
        await imageTrigger.focus()
        await page.keyboard.press('Enter')
        const imageDialog = page.getByRole('dialog', {
          name: 'Public asset',
          exact: true,
        })
        await imageDialog.waitFor()
        await imageDialog
          .getByAltText('Public asset')
          .evaluate((img) => img.decode())
        // Readers press Tab after the dialog has opened, not mid-animation.
        await imageDialog.evaluate((node) =>
          Promise.all(
            node.getAnimations({ subtree: true }).map((item) => item.finished)
          )
        )
        await imageDialog.getByRole('button', { name: 'Close image' }).focus()
        await page.keyboard.press('Tab')
        // Base UI focus guards receive Tab at the edges and move focus back
        // inside the dialog; wait for that hand-off rather than the guard.
        const trapped = await imageDialog.evaluate(
          (node) =>
            new Promise((resolve) => {
              const deadline = performance.now() + 2000
              ;(function check() {
                if (node.contains(document.activeElement)) resolve(true)
                else if (performance.now() > deadline) resolve(false)
                else requestAnimationFrame(check)
              })()
            })
        )
        assert.ok(
          trapped,
          `Focus left the image dialog: ${await page.evaluate(
            () => document.activeElement?.outerHTML.slice(0, 160) ?? 'none'
          )}`
        )
        await page.keyboard.press('Escape')
        await imageDialog.waitFor({ state: 'hidden' })
        assert.ok(
          await imageTrigger.evaluate((node) => document.activeElement === node)
        )
        await page.getByRole('button', { name: 'Open sidebar' }).click()
        await page
          .getByRole('dialog', { name: 'Documentation navigation' })
          .waitFor()
        await page.keyboard.press('Escape')
        await page
          .getByRole('dialog', { name: 'Documentation navigation' })
          .waitFor({ state: 'hidden' })
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth
          ),
          true
        )
        if (process.env.RDX_THEME_SCREENSHOTS)
          await page.screenshot({
            path: path.join(
              process.env.RDX_THEME_SCREENSHOTS,
              'docs-mobile.png'
            ),
          })
        await page.goto(`${running.base}/docs/init/intro`)
        await page.getByRole('button', { name: 'Open sidebar' }).click()
        const navigation = page.getByRole('dialog', {
          name: 'Documentation navigation',
        })
        await navigation.getByRole('link', { name: 'New page' }).click()
        await page.waitForURL('**/docs/init/new')
        await navigation.waitFor({ state: 'hidden' })
        await page.getByRole('button', { name: 'Open sidebar' }).click()
        await navigation.waitFor()
        await page.goBack()
        await page.waitForURL('**/docs/init/intro')
        await navigation.waitFor({ state: 'hidden' })
        await page.getByRole('button', { name: 'Open sidebar' }).click()
        await navigation.waitFor()
        await page.keyboard.press('Escape')
        await navigation.waitFor({ state: 'hidden' })
        await verifyMobileSidebarMotion(page, running.base)
        await verifyMobilePageTransitions(page, running.base)
        await verifyMobilePageSwipe(page, running.base)
        await verifyHighlighting(page, running.base)
        await verifyMermaid(page, running.base)
        await verifyKeyboardShortcuts(page, running.base)
        await verifyProjectComponents(page, running.base)
        await verifySkipLink(page, running.base)
        await verifySidebarReflow(page, running.base)
        await verifyPersistentNavigation(page, running.base, '/docs/init/plain')
        await verifyTableWrapping(page, running.base, '/docs/init/components')
        await verifyCodeWrap(browser, running.base)
        await verifySteps(page, running.base, '/docs/init/components')
        await verifyStepsList(page, running.base, '/docs/reference/steps-list')
        await verifyAnalyticsScript(page, running.base)
        await verifyPageWidth(page, running.base, [
          '/',
          '/docs/init/intro',
          '/docs/init/components',
          '/docs/init/code',
        ])
        assert.deepEqual(errors, [])
      } finally {
        await browser.close()
      }
    }

    running.close()
    running = undefined

    // live: false keeps unreleased docs out of production.
    await writeFile(
      configPath,
      `import { versioning } from '@lexibase/rdx-versioning'
export default { site: { name: 'RDX' }, analytics: 'vercel', plugins: [versioning({ live: false })] }`
    )
    await command(rootDir, cli, ['prepare'])
    await command(rootDir, nextCli, ['build', path.join(rootDir, '.rdx')])
    running = await server(rootDir, 'start')
    for (const [from, to] of [
      ['/docs', '/docs/2.1.0'],
      ['/docs/init/intro', '/docs/2.1.0/init/intro'],
      ['/docs/init/new', '/docs/2.1.0/init/new'],
    ]) {
      const response = await fetch(`${running.base}${from}`, {
        redirect: 'manual',
      })
      // Temporary: the destination moves to each new edition.
      assert.equal(response.status, 307, `${from}\n${running.logs()}`)
      assert.equal(response.headers.get('location'), to)
    }
    const released = await (
      await fetch(`${running.base}/docs/2.1.0/init/intro`)
    ).text()
    assert.doesNotMatch(released, /Changed live body/)
    const trigger =
      released.match(/data-rdx-version-trigger[\s\S]*?<\/button>/)?.[0] ?? ''
    assert.match(trigger, />2\.1\.0</)
    assert.doesNotMatch(trigger, />Current</)
    assert.equal(
      (await fetch(`${running.base}/docs/2.1.0/init/new`)).status,
      404
    )
    assert.equal((await fetch(`${running.base}/rdx-search/_`)).status, 404)
    assert.doesNotMatch(
      await (await fetch(`${running.base}/docs/llms.txt`)).text(),
      /Only in current|\/docs\/init\//
    )
    const analyticsBrowser = await launchBrowser()
    if (analyticsBrowser) {
      try {
        await verifyVercelAnalytics(analyticsBrowser, running.base)
      } finally {
        await analyticsBrowser.close()
      }
    }
    running.close()
    running = undefined

    await writeFile(
      path.join(rootDir, 'components/home.tsx'),
      await readFile(
        new URL('./fixtures/base-ui-home.tsx', import.meta.url),
        'utf8'
      )
    )
    await writeFile(
      configPath,
      `export default { site: { name: 'Custom site' }, docs: { toc: false }, homepage: true, analytics: { script: '/stats.js' } }`
    )
    await command(rootDir, cli, ['prepare'])
    running = await server(rootDir, 'dev')
    const custom = await (await fetch(running.base)).text()
    assert.match(custom, /Project owned homepage/)
    assert.doesNotMatch(custom, /stats\.js/, 'rdx dev counts no visits')
    const homepageBrowser = await launchBrowser()
    if (homepageBrowser) {
      try {
        const page = await homepageBrowser.newPage()
        await page.goto(`${running.base}/docs/init/toc`)
        await page
          .getByRole('heading', { name: 'Last section', exact: true })
          .waitFor()
        assert.equal(
          await page.locator('[data-rdx-toc]').count(),
          0,
          'TOC must stay off when disabled in config'
        )
        const errors = []
        page.on('pageerror', (error) => errors.push(error.message))
        page.on('console', (message) => {
          if (message.type() === 'error') errors.push(message.text())
        })
        await page.goto(running.base)
        const link = page.getByRole('link', { name: 'Documentation link' })
        assert.equal(await link.getAttribute('href'), '/docs/init/intro')
        assert.equal(await link.getAttribute('role'), null)
        assert.equal(
          await page
            .getByRole('button', { name: 'Disabled button' })
            .isDisabled(),
          true
        )
        assert.equal(
          await page.getByRole('separator').getAttribute('aria-orientation'),
          'vertical'
        )
        const trigger = page.getByRole('button', {
          name: 'Primitive test menu',
        })
        assert.match(await trigger.getAttribute('class'), /fixture-trigger/)
        await trigger.focus()
        await page.keyboard.press('ArrowDown')
        const checkbox = page.getByRole('menuitemcheckbox', {
          name: 'Show details',
        })
        await checkbox.waitFor()
        assert.equal(
          await page
            .getByRole('menuitem', { name: 'Disabled item' })
            .getAttribute('aria-disabled'),
          'true'
        )
        await checkbox.focus()
        await page.keyboard.press('Space')
        await page.waitForFunction(
          () =>
            document.querySelector('output')?.textContent === 'true:one:none'
        )
        assert.equal(await checkbox.getAttribute('aria-checked'), 'true')
        const radio = page.getByRole('menuitemradio', { name: 'Second option' })
        await radio.focus()
        await page.keyboard.press('Space')
        await page.waitForFunction(
          () =>
            document.querySelector('output')?.textContent === 'true:two:none'
        )
        assert.equal(await radio.getAttribute('aria-checked'), 'true')
        const submenu = page.getByRole('menuitem', { name: 'More actions' })
        await submenu.focus()
        await page.keyboard.press('ArrowRight')
        const action = page.getByRole('menuitem', { name: 'Run action' })
        await action.waitFor()
        await action.focus()
        await page.keyboard.press('Enter')
        await page.waitForFunction(
          () =>
            document.querySelector('output')?.textContent === 'true:two:BUTTON'
        )
        await page
          .getByRole('menu', { name: 'Primitive test menu', exact: true })
          .waitFor({ state: 'hidden' })
        await trigger.focus()
        await page.keyboard.press('Enter')
        await checkbox.waitFor()
        await page.keyboard.press('Escape')
        await page.waitForFunction(
          () => document.activeElement?.textContent === 'Primitive test menu'
        )
        await trigger.click()
        await checkbox.waitFor()
        // A modal menu covers the page with an invisible dismissal backdrop.
        // Click real coordinates rather than asking Playwright to bypass it.
        const heading = await page
          .getByRole('heading', { name: 'Project owned homepage' })
          .boundingBox()
        assert.ok(heading)
        await page.mouse.click(heading.x + 5, heading.y + 5)
        await page
          .getByRole('menu', { name: 'Primitive test menu', exact: true })
          .waitFor({ state: 'hidden' })
        assert.deepEqual(errors, [])
      } finally {
        await homepageBrowser.close()
      }
    }
  }
)
