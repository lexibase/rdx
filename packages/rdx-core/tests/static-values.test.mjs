import assert from 'node:assert/strict'
import test from 'node:test'

import remarkMdx from 'remark-mdx'
import remarkParse from 'remark-parse'
import { unified } from 'unified'

import {
  exportMarkdownBody,
  findMdxIssues,
  remarkStaticValues,
} from '../dist/mdx/index.js'
import { buildSearchIndex } from '../dist/search/index.js'

const processor = unified()
  .use(remarkParse)
  .use(remarkMdx)
  .use(remarkStaticValues)
const issues = (source, names = ['Price']) =>
  findMdxIssues(processor.runSync(processor.parse(source)), new Set(names)).map(
    ({ kind, message, position }) =>
      `${position.start.line} ${kind}: ${message}`
  )

test('literal props, text and comments are kept without a report', () => {
  assert.deepEqual(
    issues(
      `<Price n={3} low={-1.5} on={true} none={null} text={'a'} raw={\`b\`} list={['a', 1]} map={{ a: [1], 'b-c': { d: false } }} />\n\nA{' '}b {/* note */}\n\n{/* block */}`
    ),
    []
  )
})

test('code that RDX leaves out of a page is reported with its line', () => {
  const found = issues(
    `import X from './x'\n\n<Price n={1 + 1} />\n\n<Price {...props} />\n\nTotal: {value}\n\n<Price on={() => 1} />\n\n<Price list={[a]} />\n\n<Price map={{ [a]: 1 }} />\n\n<Price text={\`\${a}\`} />\n\n<div dangerouslySetInnerHTML={{ __html: 'x' }} />\n\n<Price a={{ dangerouslySetInnerHTML: 'x' }} />\n\n<Price a={/x/} />`
  )
  assert.deepEqual(
    found.map((entry) => entry.split(':')[0]),
    [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21].map((line) => `${line} code`)
  )
})

test('unknown components are reported; HTML and members of known ones are not', () => {
  assert.deepEqual(
    issues('<Price.Row />\n\n<details>x</details>\n\n<my-tag />\n\n<Nope />'),
    [
      '7 component: <Nope> is not an RDX component, and components/mdx.tsx does not export Nope.',
    ]
  )
  assert.equal(issues('a <lib.Nope /> b').length, 1)
})

test('search and Markdown exports keep text inside components and literal values', () => {
  const content = "<Price n={3} run={go()}>\n\nInside{' '}text\n\n</Price>"
  const [entry] = buildSearchIndex([
    { title: 'T', category: 'C', href: '/t', content },
  ]).entries
  assert.equal(entry.text, 'Inside text')
  const markdown = exportMarkdownBody(content, {
    sourceRoot: '/docs',
    sourcePath: '/docs/t.mdx',
    documents: [],
  })
  assert.match(markdown, /<Price n=\{3\}>/)
  assert.match(markdown, /Inside text/)
  assert.doesNotMatch(markdown, /go\(\)/)
})
