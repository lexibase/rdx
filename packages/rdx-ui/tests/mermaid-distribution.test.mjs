import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const distribution = path.join(root, 'dist/mermaid')

test('the published diagram engine is self-contained, lazy and keeps its licenses', async () => {
  const pkg = JSON.parse(
    await readFile(path.join(root, 'package.json'), 'utf8')
  )
  for (const name of Object.keys(pkg.dependencies))
    assert.doesNotMatch(name, /mermaid|roughjs|cose-base|layout-base/)
  assert.ok(pkg.devDependencies.mermaid)
  assert.ok(pkg.files.includes('dist/mermaid'))
  const files = await readdir(distribution, { recursive: true })
  assert.ok(!files.some((filename) => filename.endsWith('.map')))
  const modules = files.filter((filename) => filename.endsWith('.mjs'))
  // Each diagram type stays in a chunk of its own, loaded on first use.
  assert.ok(modules.length > 40)
  const entry = await readFile(path.join(distribution, 'mermaid.mjs'), 'utf8')
  assert.match(entry, /import\("\.\/chunks\//)
  for (const filename of modules) {
    const source = await readFile(path.join(distribution, filename), 'utf8')
    // Bundlers cannot follow an address computed at run time.
    assert.doesNotMatch(source, /\bimport\((?!["'])/, filename)
  }
  const license = await readFile(path.join(distribution, 'LICENSE'), 'utf8')
  for (const name of ['mermaid', '@mermaid-js/core', 'roughjs'])
    assert.match(license, new RegExp(`^${name} \\d`, 'm'))
})

test('diagrams of different types render without a browser', async () => {
  const { default: mermaid, loadHandDrawn } =
    await import('../dist/mermaid/mermaid.mjs')
  await mermaid.registerPlugins([await loadHandDrawn()])
  mermaid.initialize({ output: { cssVariables: false } })
  for (const source of [
    'flowchart LR\n A[Write] --> B[Publish]',
    'sequenceDiagram\n A->>B: Publish',
    'classDiagram\n A <|-- Publish',
    'pie\n "Publish" : 10',
  ]) {
    const { svg } = await mermaid.render('test', source)
    assert.match(svg, /^<svg[\s>]/)
    assert.match(svg, /Publish/)
    assert.doesNotMatch(svg, /var\(--/)
  }
  const plain = await mermaid.render('plain', 'flowchart LR\n A --> B')
  const drawn = await mermaid.render(
    'drawn',
    '---\nconfig:\n  look: handDrawn\n---\nflowchart LR\n A --> B'
  )
  assert.ok(drawn.svg.length > plain.svg.length * 2)
})
