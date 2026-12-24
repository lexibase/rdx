import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

import { createJiti } from 'jiti'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const {
  PathnameContext,
} = require('next/dist/shared/lib/hooks-client-context.shared-runtime')
const jiti = createJiti(import.meta.url, {
  moduleCache: true,
  fsCache: false,
  jsx: { runtime: 'automatic' },
})
const { DocsNavigation, DocsVersionDropdown, DocsLanguageDropdown } =
  await jiti.import('../../rdx-ui/src/components/docs-navigation.tsx')

const location = { root: '/en/docs', first: 'guides/intro' }

/** Props the wrapped menu receives for the page open at `pathname`. */
function menuOptions(Menu, pathname, options) {
  let received
  function Inspect() {
    received = Menu({ options, currentId: 'current', current: 'en', location })
    return null
  }
  renderToStaticMarkup(
    createElement(
      PathnameContext.Provider,
      { value: pathname },
      createElement(Inspect)
    )
  )
  return received.props.options.map((option) => option.href)
}

function currentLink(pathname) {
  const html = renderToStaticMarkup(
    createElement(
      PathnameContext.Provider,
      { value: pathname },
      createElement(DocsNavigation, {
        location,
        categories: [
          {
            title: 'Guides',
            links: [
              { label: 'Intro', href: '/en/docs/guides/intro' },
              { label: 'Ação', href: '/en/docs/guides/a%C3%A7%C3%A3o' },
            ],
          },
        ],
      })
    )
  )
  const links = html.match(/<a [^>]*>/g) ?? []
  return links
    .filter((link) => link.includes('aria-current="page"'))
    .map((link) => link.match(/href="([^"]+)"/)[1])
}

test('the page tree follows the URL, encoded or not, and the bare address', () => {
  const intro = ['/en/docs/guides/intro']
  assert.deepEqual(currentLink('/en/docs'), intro)
  assert.deepEqual(currentLink('/en/docs/guides/intro'), intro)
  assert.deepEqual(currentLink('/en/docs/guides/intro/'), intro)
  for (const pathname of [
    '/en/docs/guides/ação',
    '/en/docs/guides/a%C3%A7%C3%A3o',
  ])
    assert.deepEqual(currentLink(pathname), ['/en/docs/guides/a%C3%A7%C3%A3o'])
})

test('version and language links keep the open page when it exists there', () => {
  const versions = [
    { id: 'current', root: '/en/docs', missing: [], href: '/unused' },
    {
      id: '1.0.0',
      root: '/en/docs/1.0.0',
      missing: ['guides/new'],
      href: '/en/docs/1.0.0/guides/intro',
    },
  ]
  assert.deepEqual(
    menuOptions(
      DocsVersionDropdown,
      '/en/docs/guides/a%C3%A7%C3%A3o',
      versions
    ),
    ['/en/docs/guides/a%C3%A7%C3%A3o', '/en/docs/1.0.0/guides/a%C3%A7%C3%A3o']
  )
  assert.deepEqual(
    menuOptions(DocsVersionDropdown, '/en/docs/guides/new', versions),
    ['/en/docs/guides/new', '/en/docs/1.0.0/guides/intro']
  )
  // Language links are plain anchors, so theirs already carry the base path.
  const languages = [
    { code: 'en', label: 'English', href: '/base/en/docs' },
    { code: 'pt-BR', label: 'Português', href: '/base/pt-br/docs' },
  ]
  assert.deepEqual(
    menuOptions(DocsLanguageDropdown, '/en/docs/guides/new', languages),
    ['/base/en/docs/guides/new', '/base/pt-br/docs/guides/new']
  )
})
