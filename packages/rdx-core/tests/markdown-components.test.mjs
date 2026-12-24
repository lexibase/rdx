import assert from 'node:assert/strict'
import test from 'node:test'
import path from 'node:path'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkMdx from 'remark-mdx'
import {
  remarkDocumentationComponents,
  remarkDocumentLinks,
  exportMarkdownBody,
} from '../dist/mdx/index.js'

function parse(source, links, { mdx = true } = {}) {
  const parser = unified().use(remarkParse)
  if (mdx) parser.use(remarkMdx)
  parser.use(remarkDocumentationComponents)
  if (links) parser.use(remarkDocumentLinks, links)
  return parser.runSync(parser.parse(source), { value: source })
}
test('Markdown exports keep colons readable in text and link destinations', () => {
  const output = exportMarkdownBody(
    'Edit the file at your root:\n\n```ts\nx\n```\n\nSee the [license](https://example.com/LICENSE) at 10:30.\n\n:::note\nKept.\n:::\n',
    {
      sourceRoot: path.resolve('fixtures'),
      sourcePath: path.resolve('fixtures/intro.mdx'),
      documents: [],
    }
  )
  assert.doesNotMatch(output, /\\:/)
  assert.match(output, /\[license\]\(https:\/\/example\.com\/LICENSE\)/)
  assert.match(output, /^:::note\nKept\.\n:::$/m)
})

function nodes(tree, name) {
  return [
    ...(tree.name === name ? [tree] : []),
    ...(tree.children ?? []).flatMap((child) => nodes(child, name)),
  ]
}

test('Steps lists keep their titles as headings in Markdown and MDX', () => {
  const source =
    '::::steps{list}\n\n### Run `install`\n\n:::tabs\n\n### pnpm\n\npnpm install\n\n:::\n\n### Verify\n\nOpen the page.\n\n::::'
  for (const mdx of [false, true]) {
    const tree = parse(source, undefined, { mdx })
    assert.equal(nodes(tree, 'Steps').length, 0)
    const [list] = nodes(tree, 'StepsList')
    assert.deepEqual(
      list.children.map((item) => [
        item.name,
        item.children[0].type,
        item.children[0].depth,
        item.children[1].name ?? item.children[1].type,
      ]),
      [
        ['StepsListItem', 'heading', 3, 'Tabs'],
        ['StepsListItem', 'heading', 3, 'paragraph'],
      ]
    )
    assert.equal(list.children[0].children[0].children[1].type, 'inlineCode')
    for (const option of ['{lista}', '{list=true}', '{list .wide}', '{#id}'])
      assert.throws(
        () =>
          parse(`:::steps${option}\n\n### One\n\nText\n\n:::`, undefined, {
            mdx,
          }),
        /:::steps accepts only \{list\}/,
        option
      )
    assert.throws(
      () =>
        parse(':::steps {list}\n\n### One\n\nText\n\n:::', undefined, { mdx }),
      /Write :::steps\{list\} without a space/
    )
    assert.throws(
      () =>
        parse(':::tabs{list}\n\n### One\n\nText\n\n:::', undefined, { mdx }),
      /:tabs does not accept attributes/
    )
  }
  for (const file of ['intro.md', 'intro.mdx'])
    assert.match(
      exportMarkdownBody(source, {
        sourceRoot: path.resolve('fixtures'),
        sourcePath: path.resolve('fixtures', file),
        documents: [],
      }),
      /^::::steps\{list\}$/m
    )
})

test('Steps keep their order and nested tabs in Markdown and MDX', () => {
  const source =
    '::::steps\n\n### Install\n\n:::tabs\n\n### pnpm\n\npnpm install\n\n:::\n\n### Verify\n\nOpen the page.\n\n::::'
  for (const mdx of [false, true]) {
    const tree = parse(source, undefined, { mdx })
    const [steps] = nodes(tree, 'Steps')
    assert.deepEqual(
      steps.children.map((step) => [
        step.name,
        step.children[0].children[0].value,
        step.children[1].name ?? step.children[1].type,
      ]),
      [
        ['Step', 'Install', 'Tabs'],
        ['Step', 'Verify', 'paragraph'],
      ]
    )
    assert.throws(
      () => parse(':::steps\nMissing title\n:::', undefined, { mdx }),
      /Start :::steps items with ### Title/
    )
  }
})

test('disabled tab markers work identically in Markdown and MDX', () => {
  for (const mdx of [false, true]) {
    const tree = parse(
      ':::tabs\n### npm {disabled}\nHidden\n### pnpm\nVisible\n:::',
      undefined,
      { mdx }
    )
    const [tabs] = nodes(tree, 'Tabs')
    assert.equal(tabs.attributes[0].value, 'item-2')
    const triggers = nodes(tree, 'TabsTrigger')
    assert.equal(triggers[0].children[0].value, 'npm')
    assert.ok(triggers[0].attributes.some(({ name }) => name === 'disabled'))
    assert.equal(nodes(tree, 'TabsContent').length, 1)
    assert.equal(JSON.stringify(tree).includes('Hidden'), false)
    assert.throws(
      () =>
        parse(':::tabs\n### npm {disabled}\nHidden\n:::', undefined, { mdx }),
      /at least one enabled tab/
    )
    for (const title of [
      'npm \\{disabled}',
      'npm `{disabled}`',
      'npm{disabled}',
      'npm &#123;disabled}',
    ]) {
      if (mdx && title === 'npm{disabled}') continue
      const literal = parse(`:::tabs\n### ${title}\nVisible\n:::`, undefined, {
        mdx,
      })
      assert.equal(
        nodes(literal, 'TabsTrigger')[0].attributes.some(
          ({ name }) => name === 'disabled'
        ),
        false
      )
    }
  }
})

test('Markdown exports preserve disabled tab flags without exposing MDX expressions', () => {
  const source =
    ':::tabs\n### npm {disabled}\nUnavailable\n### pnpm\nAvailable\n\n{privateValue}\n:::\n\n{disabled}'
  const output = exportMarkdownBody(source, {
    sourceRoot: path.resolve('fixtures'),
    sourcePath: path.resolve('fixtures/intro.mdx'),
    documents: [],
  })
  assert.match(output, /### npm \{disabled\}/)
  assert.equal(output.match(/\{disabled\}/g)?.length, 1)
  assert.doesNotMatch(output, /privateValue/)
  const tree = parse(output, undefined, { mdx: false })
  assert.equal(nodes(tree, 'TabsContent').length, 1)
  assert.ok(
    nodes(tree, 'TabsTrigger')[0].attributes.some(
      ({ name }) => name === 'disabled'
    )
  )
})

test('nested groups keep all panels, literal labels, and independent values', () => {
  const tree = parse(
    '::::accordion\n\n### Commands\n\n:::tabs\n\n### pnpm\n\nFirst\n\n### npm\n\nSecond\n\n:::\n\n### Next question\n\nAnswer\n\n::::'
  )
  assert.equal(nodes(tree, 'AccordionItem').length, 2)
  assert.equal(nodes(tree, 'TabsTrigger').length, 2)
  assert.equal(nodes(tree, 'TabsContent').length, 2)
  assert.equal(
    nodes(tree, 'TabsContent')[1].children[0].children[0].value,
    'Second'
  )
  assert.equal(
    nodes(tree, 'AccordionTrigger')[1].children[0].value,
    'Next question'
  )
  assert.equal(JSON.stringify(tree).includes('"type":"heading"'), false)
  const duplicate = parse(':::tabs\n### Same\nFirst\n### Same\nSecond\n:::')
  assert.deepEqual(
    nodes(duplicate, 'TabsContent').map((node) => node.attributes[0].value),
    ['item-1', 'item-2']
  )
})

test('relative document links inside natural components keep the source version', () => {
  const root = path.resolve('fixtures/markdown-components')
  const tree = parse(
    ':::tabs\n### Guide\n[Next](./next.mdx)\n### Other\n> [!NOTE]\n> [Next](./next.mdx)\n:::',
    {
      sourceRoot: root,
      sourcePath: path.join(root, 'intro.mdx'),
      routePrefix: '1.0.0',
      documents: [{ slug: 'next', sourcePath: path.join(root, 'next.mdx') }],
    }
  )
  const links = []
  function walk(node) {
    if (node.type === 'link') links.push(node.url)
    node.children?.forEach(walk)
  }
  walk(tree)
  assert.deepEqual(links, ['/docs/1.0.0/next', '/docs/1.0.0/next'])
})
