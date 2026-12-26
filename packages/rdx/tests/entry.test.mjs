import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import { defineConfig } from '../dist/index.js'
import { publicUi } from '../public-ui.mjs'
import { defineConfig as adapterDefineConfig } from '@lexibase/rdx-next'

const root = fileURLToPath(new URL('../', import.meta.url))
const cli = path.join(root, 'bin/rdx.mjs')

test('the main package preserves configuration identity without loading server or UI code', () => {
  assert.equal(defineConfig, adapterDefineConfig)
  const input = { site: { name: 'Framework docs' } }
  assert.equal(defineConfig(input), input)
  const child = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { defineConfig } from ${JSON.stringify(new URL('../dist/index.js', import.meta.url).href)}; console.log(defineConfig({site:{name:'Isolated'}}).site.name)`,
    ],
    { encoding: 'utf8' }
  )
  assert.equal(child.status, 0, child.stderr)
  assert.equal(child.stdout.trim(), 'Isolated')
})

test('only the listed UI modules are public, as typed re-exports', async () => {
  for (const [group, modules] of Object.entries(publicUi)) {
    const entries = await readdir(path.join(root, 'dist/ui', group))
    assert.deepEqual(
      entries.sort(),
      Object.keys(modules)
        .flatMap((name) => [`${name}.d.ts`, `${name}.js`])
        .sort()
    )
    for (const [name, names] of Object.entries(modules)) {
      const file = path.join(root, 'dist/ui', group, name)
      const source = await readFile(`${file}.js`, 'utf8')
      assert.equal(source, await readFile(`${file}.d.ts`, 'utf8'))
      assert.equal(
        source,
        `export ${names === true ? '*' : `{ ${names.join(', ')} }`} from '@lexibase/rdx-ui/${group}/${name}'\n`
      )
    }
  }
  const { exports } = JSON.parse(
    await readFile(path.join(root, 'package.json'), 'utf8')
  )
  assert.deepEqual(
    Object.keys(exports).filter((name) => name.startsWith('./ui/')),
    ['./ui/globals.css', ...Object.keys(publicUi).map((g) => `./ui/${g}/*`)]
  )
})

test('the guide lists every public UI module', async () => {
  const guide = await readFile(
    path.join(root, '../../apps/web/docs/04-features/react-components.mdx'),
    'utf8'
  )
  const listed = [...guide.matchAll(/^\| \[?`([a-z-]+)`/gm)].map(
    ([, name]) => name
  )
  assert.deepEqual(listed, Object.keys(publicUi.components))
  for (const [group, modules] of Object.entries(publicUi))
    for (const [name, names] of Object.entries(modules))
      if (names !== true)
        assert.ok(
          guide.includes(
            `import { ${names.join(', ')} } from '@lexibase/rdx/ui/${group}/${name}'`
          ),
          name
        )
})

test('the package ships its documentation as local Markdown for coding agents', async () => {
  const docs = path.join(root, 'dist/docs')
  const index = await readFile(path.join(docs, 'index.md'), 'utf8')
  const { version } = JSON.parse(
    await readFile(path.join(root, 'package.json'), 'utf8')
  )
  assert.match(index, new RegExp(`^# RDX ${version.replaceAll('.', '\\.')} `))
  const links = [...index.matchAll(/\]\(([^)]+\.md)\)/g)].map(
    ([, href]) => href
  )
  assert.ok(links.includes('getting-started/config.md'), index)
  for (const href of links) {
    const page = await readFile(path.join(docs, href), 'utf8')
    assert.match(
      page,
      new RegExp(`^---\\ntitle: .+\\n[\\s\\S]*version: "${version}"`)
    )
    // MDX code never reaches the export; local pages link to local files.
    const prose = page.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1$/gm, '')
    assert.doesNotMatch(
      prose,
      /^(?:import\s.+\sfrom\s|export\s+(?:default|const|function)\b)/m,
      href
    )
    assert.doesNotMatch(prose, /\\:/, href)
    for (const [, target] of prose.matchAll(/\]\((?!https?:|#)([^)#\s]+)/g))
      assert.match(target, /\.md$|^\.\.?\//, `${href}: ${target}`)
  }
})

test('main CLI prepares its own public-import templates without changing user sources or enabling plugins', async (t) => {
  const project = await mkdtemp(path.join(os.tmpdir(), 'rdx-entry-'))
  t.after(() => rm(project, { recursive: true, force: true }))
  const help = spawnSync(process.execPath, [cli, '--help'], {
    cwd: project,
    encoding: 'utf8',
  })
  assert.equal(help.status, 0, help.stderr)
  assert.match(help.stdout, /rdx <dev/)
  await mkdir(path.join(project, 'node_modules/@lexibase'), { recursive: true })
  await symlink(
    root,
    path.join(project, 'node_modules/@lexibase/rdx'),
    process.platform === 'win32' ? 'junction' : 'dir'
  )
  const config =
    "import { defineConfig } from '@lexibase/rdx'\nexport default defineConfig({site:{name:'Entry fixture'}})\n"
  await writeFile(path.join(project, 'rdx.config.ts'), config)
  await mkdir(path.join(project, 'docs'))
  await writeFile(path.join(project, 'docs/intro.mdx'), '# Preserve this')
  await writeFile(
    path.join(project, 'AGENTS.md'),
    '<!-- BEGIN:rdx-agent-rules -->\n<!-- END:rdx-agent-rules -->\n'
  )
  const result = spawnSync(process.execPath, [cli, 'prepare'], {
    cwd: project,
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, result.stderr)
  const { version } = JSON.parse(
    await readFile(path.join(root, 'package.json'), 'utf8')
  )
  const agents = await readFile(path.join(project, 'AGENTS.md'), 'utf8')
  assert.match(agents, new RegExp(`uses RDX ${version.replaceAll('.', '\\.')}`))
  assert.match(agents, /`node_modules\/@lexibase\/rdx\/dist\/docs\/index\.md`/)
  assert.match(result.stdout, /Updated the RDX section of AGENTS\.md/)
  assert.equal(
    await readFile(path.join(project, 'rdx.config.ts'), 'utf8'),
    config
  )
  assert.equal(
    await readFile(path.join(project, 'docs/intro.mdx'), 'utf8'),
    '# Preserve this'
  )
  const route = await readFile(
    path.join(project, '.rdx/app/docs/(rdx-live)/[[...slug]]/page.tsx'),
    'utf8'
  )
  assert.match(route, /from '@lexibase\/rdx\/runtime'/)
  assert.doesNotMatch(route, /@lexibase\/rdx-next/)
  assert.match(
    await readFile(path.join(project, '.rdx/app/globals.css'), 'utf8'),
    /@lexibase\/rdx\/styles.css/
  )
  await assert.rejects(readFile(path.join(project, 'versions.json')), /ENOENT/)
})
