import assert from 'node:assert/strict'
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'

// Bundle Mermaid's official modules into local files, one lazy chunk per
// diagram type. Consumers install none of Mermaid's packages. Its ready-made
// browser files are not usable here: they compute chunk addresses at run time,
// which bundlers such as Turbopack cannot follow.
const require = createRequire(import.meta.url)
const root = path.dirname(fileURLToPath(import.meta.url))
const output = path.join(root, 'dist/mermaid')
const files = new Map()

const { outputFiles, metafile } = await build({
  stdin: {
    contents: `export { default } from 'mermaid'
export const loadHandDrawn = () =>
  import('@mermaid-js/plugin-hand-drawn').then((module) => module.handDrawn)
`,
    resolveDir: root,
    sourcefile: 'mermaid.js',
  },
  absWorkingDir: root,
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  outdir: output,
  entryNames: 'mermaid',
  chunkNames: 'chunks/[name]-[hash]',
  outExtension: { '.js': '.mjs' },
  legalComments: 'inline',
  metafile: true,
  write: false,
  logLevel: 'warning',
})
for (const file of outputFiles)
  files.set(path.relative(output, file.path).replaceAll('\\', '/'), file.text)
for (const [filename, { imports }] of Object.entries(metafile.outputs))
  for (const { path: specifier, external } of imports)
    assert.ok(!external, `${filename} imports ${specifier} from outside`)

// Every bundled package keeps its license beside the code.
const packages = new Set()
for (const input of Object.keys(metafile.inputs)) {
  const match = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(input)
  if (match) packages.add(path.resolve(root, match[1]))
}
const licenses = []
for (const directory of packages) {
  const manifest = JSON.parse(
    await readFile(path.join(directory, 'package.json'), 'utf8')
  )
  const notices = (await readdir(directory))
    .filter((name) => /^(?:licen[cs]e|third_party_notices)/i.test(name))
    .sort()
  assert.ok(notices.length, `${manifest.name} has no license file`)
  for (const name of notices)
    licenses.push({
      title: `${manifest.name} ${manifest.version}`,
      text: (await readFile(path.join(directory, name), 'utf8'))
        .replaceAll('\r\n', '\n')
        .trim(),
    })
}
// Mermaid's packages share one license: print each distinct text once.
const texts = Map.groupBy(
  licenses.sort((a, b) => (a.title < b.title ? -1 : 1)),
  ({ text }) => text
)
files.set(
  'LICENSE',
  [...texts]
    .map(
      ([text, owners]) =>
        `${owners.map(({ title }) => title).join('\n')}\n\n${text}\n`
    )
    .join(`\n${'-'.repeat(72)}\n\n`)
)
// This private boundary describes only the API used by RDX. Public RDX types
// stay independent of Mermaid's authoring and development dependencies.
files.set(
  'mermaid.d.mts',
  `declare const mermaid: {
  initialize(config: Record<string, unknown>): void
  registerPlugins(plugins: unknown[]): Promise<void>
  render(id: string, source: string): Promise<{ svg: string }>
}
export default mermaid
export declare function loadHandDrawn(): Promise<unknown>
`
)
for (const [filename, contents] of files) {
  const target = path.join(output, filename)
  await mkdir(path.dirname(target), { recursive: true })
  // Avoid triggering Next's watcher when the distribution is unchanged.
  const previous = await readFile(target, 'utf8').catch(() => undefined)
  if (previous !== contents) await writeFile(target, contents)
}
// A Mermaid upgrade renames chunks. Remove obsolete generated modules.
for (const filename of await readdir(output, { recursive: true })) {
  if (
    /\.(?:mjs|mts|map)$/.test(filename) &&
    !files.has(filename.replaceAll('\\', '/'))
  )
    await unlink(path.join(output, filename))
}
const { version } = require('mermaid/package.json')
console.log(
  `[rdx-ui] Prepared Mermaid ${version}: ${outputFiles.length} browser modules.`
)
