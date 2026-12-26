import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

import { createJiti } from 'jiti'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const packageRoot = fileURLToPath(new URL('../', import.meta.url))
const cli = path.join(packageRoot, 'bin/rdx.mjs')
const jiti = createJiti(import.meta.url, {
  moduleCache: false,
  fsCache: false,
  jsx: { runtime: 'automatic' },
})
const { compileDocumentation, getProjectComponents } = await jiti.import(
  '../src/runtime/mdx.ts'
)

async function project(t, files, plugins = '') {
  const rootDir = await mkdtemp(path.join(packageRoot, '.mdx-components-'))
  t.after(() => rm(rootDir, { recursive: true, force: true }))
  const scope = path.join(rootDir, 'node_modules/@lexibase')
  const links = [
    ['rdx-versioning', 'rdx-plugin-versioning'],
    ['rdx-i18n', 'rdx-plugin-i18n'],
  ].map(([name, folder]) => [
    path.join(scope, name),
    path.resolve(packageRoot, '..', folder),
  ])
  await mkdir(scope, { recursive: true })
  for (const [link, target] of links)
    await symlink(
      target,
      link,
      process.platform === 'win32' ? 'junction' : 'dir'
    )
  t.after(async () => {
    for (const [link] of links) await rm(link, { force: true })
  })
  await write(rootDir, {
    'package.json': '{"type":"module"}',
    'versions.json': '{"active":[],"archived":[]}',
    'rdx.config.ts': `import { versioning } from '@lexibase/rdx-versioning'
import { i18n } from '@lexibase/rdx-i18n'
void i18n
export default { site: { name: 'Atlas' }, plugins: [versioning()${plugins}] }`,
    ...files,
  })
  return rootDir
}
async function write(rootDir, files) {
  for (const [name, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(rootDir, name)), { recursive: true })
    await writeFile(path.join(rootDir, name), content)
  }
}
function run(cwd, ...args) {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [cli, ...args],
    { cwd, encoding: 'utf8' }
  )
  return { status, output: stdout + stderr }
}
const page = (body) => `---\ntitle: Start\n---\n\n${body}\n`

test('the component name list matches the shared MDX components', async () => {
  const { mdxComponents } = await jiti.import(
    '../../rdx-ui/src/components/mdx-components.tsx'
  )
  const { mdxComponentNames } = await jiti.import(
    '../../rdx-ui/src/lib/mdx-component-names.ts'
  )
  assert.deepEqual(
    [...mdxComponentNames].sort(),
    Object.keys(mdxComponents)
      .filter((name) => /^[A-Z]/.test(name))
      .sort()
  )
})

test('pages pass literal props to project components, never code', async () => {
  const show = ({ children, ...props }) =>
    createElement('p', { 'data-props': JSON.stringify(props) }, children)
  const components = getProjectComponents({
    Show: show,
    helper: show,
    Empty: null,
  })
  assert.deepEqual(Object.keys(components), ['Show'])
  const links = { sourceRoot: '/d', sourcePath: '/d/a.mdx', documents: [] }
  const render = async (source) =>
    renderToStaticMarkup(
      (await compileDocumentation(source, components, links)).content
    ).replaceAll('&quot;', '"')
  assert.match(
    await render(
      `<Show plan="pro" n={3} low={-1} on={false} list={['a', { b: 1 }]} run={process.exit()} {...globalThis} />`
    ),
    /data-props="\{"plan":"pro","n":3,"low":-1,"on":false,"list":\["a",\{"b":1\}\]\}"/
  )
  assert.match(await render(`a <Show n={2}>in{' '}side</Show>`), /in side/)
  assert.doesNotMatch(
    await render(`<div dangerouslySetInnerHTML={{ __html: '<i>x</i>' }} />`),
    /<i>/
  )
  await assert.rejects(
    render('text\n\n<Other />'),
    /^Error: \[RDX\] Could not compile \/d\/a\.mdx: <Other> is not an RDX component, and components\/mdx\.tsx does not export Other/
  )
})

test('rdx check finds unknown components and ignored code', async (t) => {
  const rootDir = await project(t, {
    'components/mdx.tsx':
      "export type { Props } from './price'\nexport { Price as PriceTable } from './price'\nexport const Demo = () => null, Chart = () => null\nexport function Note() { return null }\nexport interface Extra {}\nexport * as Icons from './icons'\n",
    'docs/start.mdx': page(
      '<PriceTable n={3} />\n\n<Demo /><Chart /><Note />\n\n<Icons.Star />\n\n<Callout>x</Callout>'
    ),
  })
  const valid = run(rootDir, 'check')
  assert.equal(valid.status, 0, valid.output)

  await write(rootDir, {
    'docs/start.mdx': page("import X from './x'\n\n<PriceTabel n={x} />"),
  })
  const invalid = run(rootDir, 'check')
  assert.equal(invalid.status, 1)
  assert.match(
    invalid.output,
    /docs\/start\.mdx:5:1 \[code\] import and export/
  )
  assert.match(
    invalid.output,
    /docs\/start\.mdx:7:1 \[component\] <PriceTabel>[^\n]*\n {2}Did you mean "PriceTable"\?/
  )
  assert.match(invalid.output, /docs\/start\.mdx:7:1 \[code\] n is left out/)

  for (const [source, message] of [
    ['export default function X() {}', /mdx\.tsx:1: Export components by name/],
    ["\nexport * from './x'", /mdx\.tsx:2: List each component/],
    ['export const price = () => null', /start with a capital letter/],
    ['export const Tabs = () => null', /"Tabs" is already an RDX component/],
  ]) {
    await write(rootDir, { 'components/mdx.tsx': source })
    const result = run(rootDir, 'check')
    assert.equal(result.status, 1)
    assert.match(result.output, message)
  }
})

test('an edition keeps its own copy of the components and what they import', async (t) => {
  const icon = Buffer.from([0x89, 0x50, 0xff, 0x00])
  const rootDir = await project(
    t,
    {
      'components/mdx.tsx': "export { Price } from './price.js'\n",
      'components/price.tsx':
        "import icon from '../assets/icon.png'\nimport './price.css'\nimport { useState } from 'react'\nimport data from '../lib/data'\nexport const Price = () => [icon, data, useState]\n",
      'components/price.css': "@import './base.css';\n",
      'components/base.css': '.a { color: red }\n',
      'components/unused.tsx': 'export {}\n',
      'assets/icon.png': icon,
      'lib/data/index.ts': "export { default } from './values.json'\n",
      'lib/data/values.json': '{}',
      'docs/start.mdx': page('<Price />'),
      'locale/pt-br/docs/start.mdx': page('<Price n={1} />'),
    },
    ", i18n({ locales: ['pt-BR'] })"
  )
  const created = run(rootDir, 'version', '1.0.0')
  assert.equal(created.status, 0, created.output)
  const copy = path.join(rootDir, 'versioned_docs/version-1.0.0/_components')
  for (const name of [
    'components/mdx.tsx',
    'components/price.tsx',
    'components/price.css',
    'components/base.css',
    'lib/data/index.ts',
    'lib/data/values.json',
  ])
    assert.equal(
      await readFile(path.join(copy, name), 'utf8'),
      await readFile(path.join(rootDir, name), 'utf8'),
      name
    )
  assert.deepEqual(await readFile(path.join(copy, 'assets/icon.png')), icon)
  await assert.rejects(access(path.join(copy, 'components/unused.tsx')))

  // The project can drop the component without touching the edition.
  await rm(path.join(rootDir, 'components'), { recursive: true })
  await write(rootDir, {
    'docs/start.mdx': page('Plain'),
    'locale/pt-br/docs/start.mdx': page('Simples'),
  })
  const checked = run(rootDir, 'check')
  assert.equal(checked.status, 0, checked.output)
  const prepared = run(rootDir, 'prepare')
  assert.equal(prepared.status, 0, prepared.output)
  const docs = path.join(rootDir, '.rdx/app/(rdx-locales)/[locale]/docs')
  const folder = path.join(docs, '(rdx-editions)/1.0.0/[[...slug]]')
  const [, target] = (
    await readFile(path.join(folder, 'page.tsx'), 'utf8')
  ).match(/import \* as components from "([^"]+)"/)
  assert.equal(
    path.resolve(folder, `${target}.tsx`),
    path.join(copy, 'components/mdx.tsx')
  )
  const live = path.join(docs, '(rdx-live)/[[...slug]]')
  const [, registry] = (
    await readFile(path.join(live, 'page.tsx'), 'utf8')
  ).match(/import \{ components \} from '([^']+)'/)
  assert.equal(path.resolve(live, registry), path.join(rootDir, '.rdx/rdx-mdx'))
})

test('an edition is not created when a component file is missing', async (t) => {
  const rootDir = await project(t, {
    'components/mdx.tsx': "export { Price } from './price'\n",
    'docs/start.mdx': page('Text'),
  })
  const result = run(rootDir, 'version', '1.0.0')
  assert.equal(result.status, 1)
  assert.match(
    result.output,
    /components\/mdx\.tsx imports "\.\/price", which does not exist/
  )
  await assert.rejects(
    access(path.join(rootDir, 'versioned_docs/version-1.0.0'))
  )
})
