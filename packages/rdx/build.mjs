import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import {
  cp,
  lstat,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { bundleDocs, findDocsSource } from './bundle-docs.mjs'
import { publicUi } from './public-ui.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))
const out = path.join(root, 'dist')
const require = createRequire(import.meta.url)
const adapter = path.resolve(
  path.dirname(fileURLToPath(import.meta.resolve('@lexibase/rdx-next'))),
  '..'
)
assert.equal(path.relative(root, out), 'dist')
try {
  assert.equal(
    (await lstat(out)).isSymbolicLink(),
    false,
    'Build output must not be a link'
  )
} catch (error) {
  if (error.code !== 'ENOENT') throw error
}
await rm(out, { recursive: true, force: true })
await mkdir(out, { recursive: true })

async function emit(filename, content) {
  await mkdir(path.dirname(path.join(out, filename)), { recursive: true })
  await writeFile(path.join(out, filename), content)
}

for (const [name, target] of Object.entries({
  index: '@lexibase/rdx-next',
  runtime: '@lexibase/rdx-next/runtime',
  config: '@lexibase/rdx-next/config',
})) {
  for (const extension of ['js', 'd.ts'])
    await emit(`${name}.${extension}`, `export * from '${target}'\n`)
}
await emit(
  'postcss.config.js',
  "export { default } from '@lexibase/rdx-next/postcss.config'\n"
)
await emit('styles.css', "@import '@lexibase/rdx-next/styles.css';\n")
await emit('styles.d.css.ts', 'export {}\n')
await emit('ui/globals.css', "@import '@lexibase/rdx-ui/globals.css';\n")
await emit('ui/globals.d.css.ts', 'export {}\n')

// Proxy the public UI modules without bundling or recreating components.
for (const [group, modules] of Object.entries(publicUi)) {
  for (const [name, names] of Object.entries(modules)) {
    const target = `@lexibase/rdx-ui/${group}/${name}`
    require.resolve(target)
    const source =
      names === true
        ? `export * from '${target}'\n`
        : `export { ${names.join(', ')} } from '${target}'\n`
    for (const extension of ['js', 'd.ts'])
      await emit(`ui/${group}/${name}.${extension}`, source)
  }
}

await cp(path.join(adapter, 'templates/runtime'), path.join(out, 'templates'), {
  recursive: true,
})
async function rewrite(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name)
    if (entry.isDirectory()) await rewrite(filename)
    else if (/\.(?:tsx?|mjs|css)$/.test(entry.name)) {
      const source = await readFile(filename, 'utf8')
      await writeFile(
        filename,
        source.replaceAll('@lexibase/rdx-next', '@lexibase/rdx')
      )
    }
  }
}
await rewrite(path.join(out, 'templates'))

// Ship the documentation of this exact version for coding agents (AGENTS.md).
const { version } = JSON.parse(
  await readFile(path.join(root, 'package.json'), 'utf8')
)
const docsDir = await findDocsSource(
  path.resolve(root, '../../apps/web'),
  version
)
const pages = await bundleDocs({
  docsDir,
  version,
  emit: (filename, content) => emit(path.join('docs', filename), content),
})
console.log(
  `RDX entry package prepared with shared runtime, UI exports, templates and ${pages} documentation pages from ${path.relative(root, docsDir)}.`
)
