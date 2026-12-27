import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  createRdxProject,
  getDocument,
  getDocsIndex,
  getRelatedDocumentLinks,
} from '../dist/index.js'
import {
  checkDocumentation,
  formatDocumentationCheck,
} from '../dist/check/index.js'

async function fixture(t, files, sources = [], plugins = []) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rdx-check-'))
  t.after(() => fs.rmSync(rootDir, { recursive: true, force: true }))
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(rootDir, file)), { recursive: true })
    fs.writeFileSync(path.join(rootDir, file), content)
  }
  return createRdxProject(
    {
      site: { name: 'Docs', url: 'https://docs.example.com' },
      homepage: true,
      plugins: [
        ...plugins,
        ...(sources.length
          ? [{ name: 'fixtures', apiVersion: 1, setup: () => ({ sources }) }]
          : []),
      ],
    },
    { rootDir, command: 'check' }
  )
}

test('frontmatter mistakes stop live pages, and never published editions', async (t) => {
  const page = (...lines) =>
    `---\ntitle: Page\n${lines.join('\n')}\n---\n\nText`
  const wrong = page(
    'order: "2"',
    'highlighting: importnt',
    'navTitle: 12',
    'description: 2026-01-01',
    'link_position: 3',
    'highlight: new',
    'tags: [a]'
  )
  const project = await fixture(
    t,
    {
      'docs/wrong.md': wrong,
      'docs/old.md': '---\n"link_position": 3\n---\n\nText',
      'docs/lost.md': '---\nLost text\n---\n\nText',
      'docs/right.md': page('order: 1.5', 'navTitle:', "sourceHash: '123'"),
      'docs/none.md': 'Text',
      'v1/wrong.md': wrong,
    },
    [
      {
        id: 'v1',
        label: '1.0.0',
        version: '1.0.0',
        docsDir: 'v1',
        routePrefix: '1.0.0',
      },
    ]
  )
  const report = checkDocumentation(project)
  assert.deepEqual(
    report.diagnostics.map(({ file, line, code, message, suggestion }) => [
      `${file}:${line} ${code}`,
      message.split('. ')[0],
      suggestion,
    ]),
    [
      [
        'docs/lost.md:1 frontmatter',
        'The text between the first two --- lines is not shown',
        undefined,
      ],
      [
        'docs/old.md:2 frontmatter',
        'link_position was removed in RDX 8',
        undefined,
      ],
      [
        'docs/wrong.md:3 frontmatter',
        'order must be a number, without quotes.',
        undefined,
      ],
      [
        'docs/wrong.md:4 frontmatter',
        'highlighting must be important or new.',
        'important',
      ],
      ['docs/wrong.md:5 frontmatter', 'navTitle must be text', undefined],
      ['docs/wrong.md:6 frontmatter', 'description must be text', undefined],
      [
        'docs/wrong.md:7 frontmatter',
        'link_position was removed in RDX 8',
        undefined,
      ],
    ]
  )
  const fields = report.warnings.filter(({ code }) => code === 'frontmatter')
  assert.deepEqual(
    fields.map(({ file, line, suggestion }) => [file, line, suggestion]),
    [
      ['docs/wrong.md', 8, 'highlighting'],
      ['docs/wrong.md', 9, undefined],
    ]
  )
  assert.match(
    formatDocumentationCheck(report),
    /\[warning: frontmatter\] "highlight" is not a field of RDX pages and has no effect\.\n {2}Did you mean "highlighting"\?/
  )
  // Editions keep the order they were published with.
  const [{ pages }] = getDocsIndex({
    docsDir: path.join(project.rootDir, 'v1'),
  })
  assert.equal(pages[0].position, 3)
})

test('links reach the steps of a list, but not the ones of a card', async (t) => {
  const steps = (option) =>
    `:::steps${option}\n\n### Verify\n\nOpen it.\n\n:::\n\n[Step](#verify)`
  const project = await fixture(t, {
    'docs/list.md': steps('{list}'),
    'docs/card.md': steps(''),
  })
  assert.deepEqual(
    checkDocumentation(project).diagnostics.map(({ file, code }) => [
      file,
      code,
    ]),
    [['docs/card.md', 'anchor']]
  )
})

test('heading fragments include footnote numbers and ignore unused footnote headings', async (t) => {
  const content =
    '[^unused]:\n    ## Setup2\n\nIntro[^first].\n\n## Setup[^second]\n\n## Setup2\n\n## Again[^first]\n\n[^second]: Second.\n[^first]: First.\n\n[First](#setup2) [Second](#setup2-1) [Again](#again1)'
  const project = await fixture(t, {
    'docs/intro.md': content,
    'docs/other.mdx': content,
  })
  assert.deepEqual(checkDocumentation(project).diagnostics, [])
  fs.appendFileSync(
    path.join(project.rootDir, 'docs/intro.md'),
    '\n\n[Missing](#again2)'
  )
  const { diagnostics } = checkDocumentation(project)
  assert.equal(diagnostics.length, 1)
  assert.equal(diagnostics[0].code, 'anchor')
  assert.match(diagnostics[0].message, /#again2/)
})

test('generated text endpoints are valid links without accepting nonexistent exports', async (t) => {
  const project = await fixture(
    t,
    {
      'docs/intro.md': [
        '[Index](/docs/llms.txt)',
        '[Markdown](/rdx-markdown/docs/intro.md)',
        '[Release Markdown](/rdx-markdown/changelog/1.0.0.md)',
        '[Missing](/rdx-markdown/docs/missing.md)',
        '[Missing release](/rdx-markdown/changelog/2.0.0.md)',
        '[Version index](/docs/1.0.0/llms.txt)',
      ].join('\n\n'),
      'changelog/1.0.0.md':
        '---\nversion: "1.0.0"\ndate: "2026-11-19"\ntitle: Release\n---\nFixes.',
    },
    [],
    [{ name: '@lexibase/rdx-changelog', apiVersion: 1 }]
  )
  const { diagnostics } = checkDocumentation(project)
  assert.deepEqual(
    diagnostics.map(({ line }) => line),
    [7, 9, 11]
  )
})

test('localized homepages and text endpoints respect configured languages, fallback and basePath', async (t) => {
  const project = await fixture(
    t,
    {
      'docs/intro.md': [
        '[English home](/en)',
        '[Portuguese home](https://docs.example.com/tool/pt-br)',
        '[English index](/en/docs/llms.txt)',
        '[Portuguese index](/pt-br/docs/llms.txt)',
        '[English export](/rdx-markdown/en/docs/intro.md)',
        '[Portuguese export](/rdx-markdown/pt-br/docs/intro.md)',
        '[Fallback export](/rdx-markdown/pt-br/docs/only-en.md)',
        '[Unknown home](/fr)',
        '[Unknown index](/fr/docs/llms.txt)',
        '[Unknown export](/rdx-markdown/fr/docs/intro.md)',
        '[English search](/en/rdx-search/_)',
        '[Portuguese search](/pt-br/rdx-search/_)',
        '[Unknown search](/fr/rdx-search/_)',
      ].join('\n\n'),
      'docs/only-en.md': 'English only.',
      'locale/pt-br/docs/intro.md': 'Introdução.',
    },
    [],
    [
      {
        name: 'locale-fixture',
        apiVersion: 1,
        setup: () => ({
          localization: {
            locales: [
              { code: 'en', label: 'English' },
              { code: 'pt-BR', label: 'Português' },
            ],
          },
        }),
      },
    ]
  )
  project.config.site.basePath = '/tool'
  const { diagnostics } = checkDocumentation(project)
  assert.deepEqual(
    diagnostics.map(({ line }) => line),
    [13, 15, 17, 19, 25]
  )
  project.config.docs.search = false
  assert.ok(
    checkDocumentation(project).diagnostics.some(({ line }) => line === 21)
  )
  project.config.homepage = false
  assert.ok(
    checkDocumentation(project).diagnostics.some(({ line }) => line === 1)
  )
})

test('page redirects resolve links and reject duplicate, occupied, and invalid aliases', async (t) => {
  const project = await fixture(t, {
    'docs/install.md':
      '---\nredirectFrom: [/docs/old, /docs/other]\n---\n## Setup\n',
    'docs/other.md': '[Old setup](/docs/old#setup)',
    'docs/z-duplicate.md': '---\nredirectFrom: [/docs/old]\n---\n',
    'docs/invalid.md': '---\nredirectFrom: [https://example.com]\n---\n',
  })
  const { diagnostics } = checkDocumentation(project)
  assert.equal(diagnostics.length, 3)
  assert.ok(
    diagnostics.some(({ message }) => /\/docs\/old.*conflicts/.test(message))
  )
  assert.ok(
    diagnostics.some(({ message }) => /\/docs\/other.*conflicts/.test(message))
  )
  assert.ok(
    diagnostics.some(({ message }) => /redirectFrom\[0\] must be/.test(message))
  )
})

test('redirect warnings preserve the query and anchor with the right public path', async (t) => {
  const project = await fixture(t, {
    'docs/01-intro.md': [
      '[Old](/docs/old?from=guide#setup)',
      '[Absolute](https://docs.example.com/site/docs/old#setup)',
      '[Broken anchor](/docs/old#missing)',
      '[Current](/docs/install#setup)',
      '[External](https://example.com/docs/old#setup)',
    ].join('\n\n'),
    'docs/start/install.md': '---\nredirectFrom: [/docs/old]\n---\n## Setup',
    'docs/install.md': '## Setup',
  })
  project.config.site.basePath = '/site'
  const report = checkDocumentation(project)
  assert.deepEqual(
    report.diagnostics.map(({ code }) => code),
    ['anchor']
  )
  assert.deepEqual(
    report.warnings.map(({ line, code, suggestion }) => [
      line,
      code,
      suggestion,
    ]),
    [
      [1, 'redirected-link', '/docs/start/install?from=guide#setup'],
      [
        3,
        'redirected-link',
        'https://docs.example.com/site/docs/start/install#setup',
      ],
    ]
  )
  assert.match(formatDocumentationCheck(report), /\[warning: redirected-link\]/)
})

test('unlinked pages warn without failing and valid content links count through aliases', async (t) => {
  const project = await fixture(t, {
    'docs/start.md':
      '---\norder: 1\nrelated: [./related.md]\nprerequisites: [./setup.md]\n---\n[Guide](/docs/old-guide)\n',
    'docs/guide.md': '---\nredirectFrom: [/docs/old-guide]\n---\n',
    'docs/related.md': '## Related',
    'docs/setup.md': '## Setup',
    'docs/alone.md': '## Alone\n\n[This page](./alone.md#alone)',
  })
  const report = checkDocumentation(project)
  assert.deepEqual(report.diagnostics, [])
  assert.deepEqual(
    report.warnings.map(({ file, code }) => [file, code]),
    [
      ['docs/alone.md', 'unlinked'],
      ['docs/start.md', 'redirected-link'],
    ]
  )
  assert.match(
    formatDocumentationCheck(report),
    /RDX check passed: 5 pages checked, 0 problems, 2 warnings\./
  )
})

test('broken links suggest a unique file, URL or heading in the intended edition', async (t) => {
  const project = await fixture(t, {
    'docs/guides/setup.mdx': [
      '[Moved](./installation.mdx?from=guide#requirements)',
      '[URL](/docs/getting-started/instalation)',
      '[Heading](../getting-started/installation.mdx#requiremens)',
      '[Ambiguous](./overview.mdx)',
      '[Escape](../../installation.mdx)',
      '[Unknown edition](/docs/99.0.0/instalation)',
    ].join('\n\n'),
    'docs/getting-started/installation.mdx': '## Requirements',
    'docs/first/overview.mdx': 'First',
    'docs/second/overview.md': 'Second',
  })
  const report = checkDocumentation(project)
  assert.deepEqual(
    report.diagnostics.map(({ suggestion }) => suggestion),
    [
      '../getting-started/installation.mdx?from=guide#requirements',
      '/docs/getting-started/installation',
      '../getting-started/installation.mdx#requirements',
      undefined,
      undefined,
      undefined,
    ]
  )
  assert.match(
    formatDocumentationCheck(report),
    /\n {2}Did you mean "\.\.\/getting-started\/installation\.mdx\?from=guide#requirements"\?/
  )
})

test('suggestions stay in the linked edition even when live content has a closer match', async (t) => {
  const project = await fixture(
    t,
    {
      'docs/installaton.mdx': 'Live',
      'docs/intro.mdx': '[Published](/docs/1.0.0/installaton)',
      'snapshot/installation.mdx': 'Published',
      'snapshot/intro.mdx': '[Moved](./old/installation.mdx)',
    },
    [
      {
        id: 'snapshot',
        label: '1.0.0',
        routePrefix: '1.0.0',
        docsDir: 'snapshot',
      },
    ]
  )
  assert.deepEqual(
    checkDocumentation(project).diagnostics.map(({ suggestion }) => suggestion),
    ['/docs/1.0.0/installation', './installation.mdx']
  )
})

test('related documents and prerequisites use relative links and report broken destinations', async (t) => {
  const project = await fixture(t, {
    'docs/intro.mdx':
      '---\nrelated: [./01-guides/install.md, ./missing.md]\n---\n',
    'docs/01-guides/install.md':
      '---\ntitle: Installation\nnavTitle: Install\n---\n',
    'docs/invalid.md': '---\nrelated: [/docs/intro]\n---\n',
    'docs/prerequisites.md':
      '---\nprerequisites: [./01-guides/install.md, ./missing.md]\n---\n',
  })
  const docsDir = path.join(project.rootDir, 'docs')
  const pages = getDocsIndex({ docsDir }).flatMap(({ pages }) => pages)
  assert.deepEqual(
    getRelatedDocumentLinks(
      ['./01-guides/install.md', './intro.mdx', './01-guides/install.md'],
      {
        sourceRoot: docsDir,
        sourcePath: path.join(docsDir, 'intro.mdx'),
        documents: pages,
      },
      'intro',
      (page) => `/pt-br/docs/1.0.0/${page.slug}`
    ),
    [{ href: '/pt-br/docs/1.0.0/guides/install', label: 'Install' }]
  )
  const { diagnostics } = checkDocumentation(project)
  assert.equal(diagnostics.length, 3)
  assert.match(diagnostics[0].message, /related\[1\].*missing\.md/)
  assert.match(diagnostics[1].message, /related\[0\].*relative/)
  assert.match(diagnostics[2].message, /prerequisites\[1\].*missing\.md/)
})

test('checks release links, anchors and public assets when changelog is active', async (t) => {
  const project = await fixture(
    t,
    {
      'docs/guides/install.md': '## Setup\n\n[Release](/changelog#v1.0.0)\n',
      'public/downloads/setup.zip': '',
      'changelog/1.0.0.mdx': [
        '---',
        "version: '1.0.0'",
        "date: '2026-11-13'",
        'title: First release',
        'links:',
        '  - label: Guide',
        '    href: /docs/guides/install#setup',
        '  - label: Missing guide',
        '    href: /docs/guides/missing',
        '---',
        '',
        '## Changes',
        '[This note](#changes) [Release](#v1.0.0)',
        '[Download](/downloads/setup.zip) [Feed](/changelog/rss.xml)',
        '[External](https://example.com/not-checked)',
        '[Section](/docs/guides/install#missing)',
        '![Image](/images/missing.png)',
        '[Release](#v2.0.0)',
      ].join('\n'),
      'changelog/broken.md': '---\ntitle: Incomplete\n---\n',
    },
    [],
    [{ name: '@lexibase/rdx-changelog', apiVersion: 1 }]
  )
  const report = checkDocumentation(project)
  assert.equal(report.checkedPages, 2)
  assert.deepEqual(
    report.diagnostics.map(({ file, line, code }) => [file, line, code]),
    [
      ['changelog/1.0.0.mdx', 1, 'page'],
      ['changelog/1.0.0.mdx', 16, 'anchor'],
      ['changelog/1.0.0.mdx', 17, 'asset'],
      ['changelog/1.0.0.mdx', 18, 'anchor'],
      ['changelog/broken.md', 1, 'syntax'],
    ]
  )
  assert.match(
    report.diagnostics[0].message,
    /links\[1\]\.href.*\/docs\/guides\/missing/
  )
})

test('valid static links, exact heading IDs, literal anchors and assets pass without requests, rendering or writes', async (t) => {
  const project = await fixture(t, {
    'docs/guides/intro.mdx': [
      '---',
      'title: Introduction',
      '---',
      '',
      "{/* (() => { throw new Error('Do not execute MDX') })() */}",
      '',
      '# Introduction',
      '',
      '[Local](guide.mdx#setup-1)',
      '[Self](#introduction)',
      '[Named](#manual)',
      '<a id="manual" />',
      '[Reference][guide]',
      '![Logo][logo]',
      '[guide]: ./guide.mdx#caf%C3%A9-and-code-',
      '[logo]: /images/logo.svg',
      '[Download](../../downloads/file%20name.txt?download=1#anything)',
      '[Absolute](https://docs.example.com/docs/guides/guide#setup)',
      '[External](https://external.example.com/missing#section)',
      '[Mail](mailto:hello@example.com)',
      '[Home](/)',
      '[Robots](/robots.txt)',
      '[Search](/rdx-search/_)',
      '```md',
      '[Example](missing.mdx)',
      '![Example](/missing.png)',
      '```',
    ].join('\n'),
    'docs/guides/guide.mdx':
      '## Setup\n\n## Setup\n\n## **Café** and `code` ![alt](/images/logo.svg)\n\n[Intro](./intro.mdx)\n',
    'public/images/logo.svg': '<svg/>',
    'public/downloads/file name.txt': 'Download',
  })
  t.mock.method(globalThis, 'fetch', () => {
    throw new Error('Do not request URLs')
  })
  const before = fs.readdirSync(project.rootDir, { recursive: true })
  const report = checkDocumentation(project)
  assert.deepEqual(report, { checkedPages: 2, diagnostics: [] })
  assert.equal(
    formatDocumentationCheck(report),
    'RDX check passed: 2 pages checked, 0 problems.'
  )
  assert.deepEqual(fs.readdirSync(project.rootDir, { recursive: true }), before)
})

test('all broken references are reported with original frontmatter-aware locations and public boundaries', async (t) => {
  const project = await fixture(t, {
    'docs/guides/intro.mdx':
      '---\ntitle: Intro\n---\n\n[Missing](missing.mdx)\n\n[Section](guide.mdx#missing)\n\n![Image](/images/missing.png)\n\n[Private](/../private.txt)\n\n[Route](/docs/not-a-page)\n',
    'docs/guides/guide.mdx': '## Setup\n',
    'private.txt': 'Not a public asset',
  })
  const report = checkDocumentation(project)
  assert.equal(report.checkedPages, 2)
  assert.deepEqual(
    report.diagnostics.map(({ file, line, column, code }) => ({
      file,
      line,
      column,
      code,
    })),
    [
      [5, 'page'],
      [7, 'anchor'],
      [9, 'asset'],
      [11, 'asset'],
      [13, 'page'],
    ].map(([line, code]) => ({
      file: 'docs/guides/intro.mdx',
      line,
      column: 1,
      code,
    }))
  )
  assert.match(formatDocumentationCheck(report), /5 problems/)
  assert.match(
    formatDocumentationCheck(report),
    /docs\/guides\/intro.mdx:7:1 \[anchor\]/
  )
})

test('public asset paths require the exact casing on disk and suggest URL-safe corrections', async (t) => {
  const project = await fixture(t, {
    'docs/intro.md': [
      '![Mismatched](/images/brand%20mark.svg?theme=light#mark)',
      '[Download](https://docs.example.com/manual/downloads/guide.pdf?dl=1#page=2)',
      '![Exact match](/Images/Brand%20Mark.svg)',
    ].join('\n\n'),
    'public/Images/Brand Mark.svg': '<svg />',
    'public/Downloads/Guide.pdf': 'Download',
  })
  project.config.site.basePath = '/manual'
  const report = checkDocumentation(project)
  assert.deepEqual(
    report.diagnostics.map(({ file, line, code, suggestion }) => ({
      file,
      line,
      code,
      suggestion,
    })),
    [
      {
        file: 'docs/intro.md',
        line: 1,
        code: 'asset',
        suggestion: '/Images/Brand%20Mark.svg?theme=light#mark',
      },
      {
        file: 'docs/intro.md',
        line: 3,
        code: 'asset',
        suggestion:
          'https://docs.example.com/manual/Downloads/Guide.pdf?dl=1#page=2',
      },
    ]
  )
  assert.ok(
    report.diagnostics.every(({ message }) => /capitalization/.test(message))
  )
  assert.match(
    formatDocumentationCheck(report),
    /Did you mean "\/Images\/Brand%20Mark\.svg/
  )
})

test('each edition has its own headings and relative targets; historical redirects are resolved without rechecking snapshots', async (t) => {
  const project = await fixture(
    t,
    {
      'docs/guides/intro.mdx':
        '[Live](guide.mdx#live)\n[Snapshot](/docs/1.0.0/guides/guide#published)\n[Alias](/docs/0.9.0/guides/guide#published)',
      'docs/guides/guide.mdx': '## Live',
      'snapshots/guides/intro.mdx': '[Snapshot](guide.mdx#published)',
      'snapshots/guides/guide.mdx': '## Published',
    },
    [
      {
        id: 'snapshot',
        label: '1.0.0',
        routePrefix: '1.0.0',
        docsDir: 'snapshots',
        badge: 'Archived',
      },
      {
        id: 'alias',
        label: '0.9.0',
        routePrefix: '0.9.0',
        docsDir: 'snapshots',
        redirectTo: '1.0.0',
      },
    ]
  )
  const initial = checkDocumentation(project)
  assert.equal(initial.checkedPages, 4)
  assert.deepEqual(initial.diagnostics, [])
  assert.deepEqual(
    initial.warnings.map(({ file }) => file),
    ['docs/guides/intro.mdx']
  )
  fs.appendFileSync(
    path.join(project.rootDir, 'snapshots/guides/intro.mdx'),
    '\n[Wrong edition](guide.mdx#live)'
  )
  const report = checkDocumentation(project)
  assert.equal(report.diagnostics.length, 1)
  assert.equal(report.diagnostics[0].file, 'snapshots/guides/intro.mdx')
  assert.equal(report.diagnostics[0].code, 'anchor')
})

test('syntax and frontmatter errors do not hide unrelated link errors or produce false missing-page errors', async (t) => {
  const project = await fixture(t, {
    'docs/bad-frontmatter.mdx': '---\ntitle: [invalid\n---\nHello',
    'docs/bad-mdx.mdx': '<Broken',
    'docs/good.mdx':
      '[Broken target exists](bad-mdx.mdx#heading)\n![Missing](/missing.png)',
  })
  const report = checkDocumentation(project)
  assert.equal(report.checkedPages, 3)
  assert.deepEqual(report.diagnostics.map(({ code }) => code).sort(), [
    'asset',
    'syntax',
    'syntax',
  ])
})

test('Markdown component labels are not headings; nested headings and literal HTML links are checked', async (t) => {
  const project = await fixture(t, {
    'docs/intro.mdx':
      ':::tabs\n\n### pnpm\n\n## Inside\n\n[Inside](#inside)\n\n:::\n\n[Not a heading](#pnpm)\n\n<img src="/missing.png" />\n\n<a href="/docs/missing">Missing</a>\n',
  })
  const report = checkDocumentation(project)
  assert.deepEqual(
    report.diagnostics.map(({ code }) => code),
    ['anchor', 'asset', 'page']
  )
})

test('duplicate literal and generated IDs report the later occurrence with frontmatter-aware locations', async (t) => {
  const project = await fixture(t, {
    'docs/intro.mdx': [
      '---',
      'title: Intro',
      '---',
      '## Setup',
      '',
      '<span id="setup">Other destination</span>',
      '',
      '<a id="manual" name="manual">Manual</a>',
      '',
      '<div id="manual">Another manual</div>',
      '',
      '<span id="later">Before the heading</span>',
      '',
      '## Later',
      '',
      '[Setup](#setup) [Manual](#manual) [Later](#later)',
    ].join('\n'),
    'docs/other.md': '## Setup\n\n## Setup\n\n[Second](#setup-1)',
  })
  const report = checkDocumentation(project)
  assert.deepEqual(
    report.diagnostics.map(({ file, line, column, code }) => ({
      file,
      line,
      column,
      code,
    })),
    [6, 10, 14].map((line) => ({
      file: 'docs/intro.mdx',
      line,
      column: 1,
      code: 'anchor',
    }))
  )
  assert.deepEqual(
    report.diagnostics.map(
      ({ message }) => /Duplicate section ID "([^"]+)"/.exec(message)?.[1]
    ),
    ['setup', 'manual', 'later']
  )
  assert.match(formatDocumentationCheck(report), /intro\.mdx:6:1 \[anchor\]/)
  assert.match(formatDocumentationCheck(report), /3 problems/)
})

test('repeated headings, distinct case, examples and dynamic IDs do not create false duplicates', async (t) => {
  const project = await fixture(t, {
    'docs/intro.mdx': [
      '## Setup',
      '',
      '## Setup',
      '',
      '<a id="manual" name="manual">Manual</a>',
      '',
      '<span id="Manual">Different capitalization</span>',
      '',
      '<span id={unknownId} />',
      '',
      '```mdx',
      '<span id="setup" />',
      '```',
      '',
      '[First](#setup) [Second](#setup-1) [Manual](#manual)',
    ].join('\n'),
  })
  assert.deepEqual(
    checkDocumentation(project).diagnostics.map(({ code, line }) => [
      code,
      line,
    ]),
    [['code', 9]]
  )
})

test('duplicate IDs inside a changelog note retain the release frontmatter offset', async (t) => {
  const project = await fixture(
    t,
    {
      'docs/intro.md': '# Intro',
      'changelog/1.0.0.mdx':
        '---\nversion: "1.0.0"\ndate: "2026-11-18"\ntitle: Release\n---\n## Changes\n\n<span id="changes" />',
    },
    [],
    [{ name: '@lexibase/rdx-changelog', apiVersion: 1 }]
  )
  const report = checkDocumentation(project)
  assert.equal(report.diagnostics.length, 1)
  assert.equal(report.diagnostics[0].file, 'changelog/1.0.0.mdx')
  assert.equal(report.diagnostics[0].line, 8)
  assert.equal(report.diagnostics[0].code, 'anchor')
})

test('the check command name is reserved for the framework', async (t) => {
  const project = await fixture(t, {})
  await assert.rejects(
    createRdxProject(
      {
        site: { name: 'Docs' },
        plugins: [
          {
            name: 'collision',
            apiVersion: 1,
            commands: [{ name: 'check', description: 'No', run() {} }],
          },
        ],
      },
      { rootDir: project.rootDir }
    ),
    /check/
  )
})

test('malformed paths and source escapes are reported; dynamic IDs and href expressions are not evaluated', async (t) => {
  const project = await fixture(t, {
    'docs/guide.mdx':
      '<span id={unknownId} />\n\n<a href={unknownHref}>Dynamic</a>\n\n[Unknown ID](#dynamic)\n\n[Escapes](../private.mdx)\n\n[Malformed](%E0%A4%A.mdx)',
    'private.mdx': '# Private',
  })
  const report = checkDocumentation(project)
  assert.deepEqual(
    report.diagnostics.map(({ code }) => code),
    ['code', 'code', 'page', 'page']
  )
  assert.match(
    formatDocumentationCheck(report),
    /escapes this documentation source/
  )
})

test('repeated checks retain frontmatter errors with YAML locations and never run executable frontmatter', async (t) => {
  const project = await fixture(t, {
    'docs/bad.mdx': '---\ntitle: Valid\nlist:\n  - item\nbroken: [\n---\nText',
    'docs/executable.mdx':
      '---js\n(() => { globalThis.__rdxCheckExecuted = true; return {} })()\n---\nText',
  })
  t.after(() => {
    delete globalThis.__rdxCheckExecuted
  })
  const first = checkDocumentation(project)
  assert.equal(first.diagnostics.length, 2)
  assert.equal(first.diagnostics[0].line, 6)
  assert.equal(first.diagnostics[0].column, 1)
  assert.match(first.diagnostics[1].message, /YAML or JSON/)
  assert.deepEqual(checkDocumentation(project), first)
  assert.equal(globalThis.__rdxCheckExecuted, undefined)
})

test('the documentation index and page loader reject executable frontmatter', async (t) => {
  const project = await fixture(t, {
    'docs/executable.mdx':
      '\uFEFF---JaVaScRiPt\r\n(() => { globalThis.__rdxFrontmatterExecuted = true; return {} })()\r\n---\r\nText',
  })
  t.after(() => {
    delete globalThis.__rdxFrontmatterExecuted
  })
  const options = { docsDir: path.join(project.rootDir, 'docs') }
  assert.throws(() => getDocsIndex(options), /YAML or JSON frontmatter/)
  assert.throws(
    () => getDocument('executable', options),
    /YAML or JSON frontmatter/
  )
  assert.equal(globalThis.__rdxFrontmatterExecuted, undefined)
})

test('JSON frontmatter and BOM/CRLF files preserve static parsing and original line numbers', async (t) => {
  const project = await fixture(t, {
    'docs/data.mdx':
      '---json\n{"title":"Data"}\n---\n\n## JSON\n\n[Section](#json)',
    'docs/windows.mdx':
      '\uFEFF---\r\ntitle: Windows\r\n---\r\n\r\n[Missing](missing.mdx)',
  })
  const report = checkDocumentation(project)
  assert.equal(report.diagnostics.length, 1)
  assert.equal(report.diagnostics[0].file, 'docs/windows.mdx')
  assert.equal(report.diagnostics[0].line, 5)
  assert.equal(report.diagnostics[0].column, 1)
})

test('mixed Markdown and MDX pages share routes, anchors and static validation', async (t) => {
  const project = await fixture(t, {
    'docs/guides/intro.md':
      '---\ntitle: Intro\n---\n## Literal {value}\n\n[Guide](guide.mdx#setup)\n\n> [!TIP]\n> Press :kbd[Enter].\n\n:::tabs\n### pnpm\npnpm dev\n### npm\nnpm run dev\n:::',
    'docs/guides/guide.mdx': '## Setup\n\n[Intro](intro.md#literal-value)',
  })
  const { getDocument, getDocsPaths } = await import('../dist/index.js')
  const options = { docsDir: path.join(project.rootDir, 'docs') }
  assert.deepEqual(
    new Set(getDocsPaths(options)),
    new Set(['guides/intro', 'guides/guide'])
  )
  assert.match(getDocument('guides/intro', options).sourcePath, /intro\.md$/)
  assert.deepEqual(checkDocumentation(project).diagnostics, [])
  fs.appendFileSync(
    path.join(project.rootDir, 'docs/guides/intro.md'),
    '\n[Missing](missing.md)\n[Missing section](guide.mdx#absent)'
  )
  assert.deepEqual(
    checkDocumentation(project).diagnostics.map(({ code }) => code),
    ['page', 'anchor']
  )
})

test('duplicate Markdown and MDX slugs fail reads and produce actionable check diagnostics', async (t) => {
  const project = await fixture(t, {
    'docs/intro.md': '# Markdown',
    'docs/intro.mdx': '# MDX',
  })
  const { getDocument, getDocsIndex } = await import('../dist/index.js')
  const options = { docsDir: path.join(project.rootDir, 'docs') }
  assert.throws(
    () => getDocsIndex(options),
    /Duplicate documentation route "intro"/
  )
  assert.throws(
    () => getDocument('intro', options),
    /Duplicate documentation route "intro"/
  )
  assert.ok(
    checkDocumentation(project).diagnostics.some(({ message }) =>
      /intro\.md.*intro\.mdx/.test(message)
    )
  )
})

test('configured logo assets are checked without executing React components', async (t) => {
  const project = await fixture(t, {
    'docs/intro.md': 'Welcome',
    'public/images/brand mark.svg': '<svg />',
  })
  project.config.navbar = { logo: '/images/brand%20mark.svg?v=2' }
  assert.deepEqual(checkDocumentation(project).diagnostics, [])
  project.config.navbar.logo = '/Images/Brand%20Mark.svg?v=2#symbol'
  const [wrongCase] = checkDocumentation(project).diagnostics
  assert.equal(wrongCase.code, 'asset')
  assert.equal(wrongCase.file, 'rdx.config.ts')
  assert.equal(wrongCase.suggestion, '/images/brand%20mark.svg?v=2#symbol')
  assert.match(wrongCase.message, /navbar.logo.*capitalization/)
  project.config.navbar.logo = '/images/missing.png'
  const report = checkDocumentation(project)
  assert.equal(report.diagnostics.length, 1)
  assert.equal(report.diagnostics[0].file, 'rdx.config.ts')
  assert.equal(report.diagnostics[0].code, 'asset')
  assert.match(report.diagnostics[0].message, /navbar.logo.*missing\.png/)
  project.config.navbar.logo = () => {
    throw new Error('Do not execute components')
  }
  assert.deepEqual(checkDocumentation(project).diagnostics, [])
})
