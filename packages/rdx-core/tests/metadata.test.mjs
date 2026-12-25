import assert from 'node:assert/strict'
import test from 'node:test'

import { defineConfig, resolveConfig } from '../dist/index.js'

test('footer starting years are optional positive integers no later than the current year', () => {
  const currentYear = new Date().getFullYear()
  for (const since of [undefined, 2004, currentYear])
    assert.equal(
      resolveConfig({ site: { name: 'Docs', since } }).site.since,
      since
    )
  for (const since of [
    '2004',
    null,
    0,
    -1,
    2020.5,
    NaN,
    Infinity,
    currentYear + 1,
  ])
    assert.throws(
      () => resolveConfig({ site: { name: 'Docs', since } }),
      /site\.since must be a positive integer no later than the current year/
    )
})

test('site.name is the required single site name', () => {
  for (const site of [
    undefined,
    null,
    {},
    { name: '' },
    { name: '  ' },
    { name: 1 },
  ])
    assert.throws(() => resolveConfig({ site }), /site(?:\.name)? (?:must|is)/)
  assert.throws(
    () => resolveConfig({ site: { name: 'Docs', title: 'Duplicate name' } }),
    /unknown option site\.title/
  )
})

test('site.url holds only the address; its folder belongs to basePath', () => {
  for (const url of ['https://docs.example.com', 'http://localhost:3000/'])
    assert.equal(resolveConfig({ site: { name: 'Docs', url } }).site.url, url)
  assert.throws(
    () =>
      resolveConfig({
        site: { name: 'Docs', url: 'https://example.com/my-tool' },
      }),
    /https:\/\/example\.com\. Set the folder of the site in site\.basePath/
  )
  for (const url of [
    '/docs',
    '',
    'javascript:alert(1)',
    'https://user:password@example.com',
    'https://example.com/?q=1',
  ])
    assert.throws(
      () => resolveConfig({ site: { name: 'Docs', url } }),
      /site\.url/
    )
})

test('complete SEO options are preserved', () => {
  const seo = {
    authors: [{ name: 'Team', url: 'https://example.com' }],
    keywords: ['documentation'],
    icons: {
      icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
      shortcut: '/favicon.ico',
      apple: '/apple.png',
    },
    manifest: '/site.webmanifest',
    openGraph: {
      type: 'website',
      siteName: 'Docs',
      locale: 'pt_BR',
      images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Docs' }],
    },
    twitter: {
      card: 'summary_large_image',
      creator: '@team',
      site: '@docs',
      images: ['/og.png'],
    },
  }
  const config = { site: { name: 'Docs' }, seo }
  assert.equal(defineConfig(config), config)
  assert.deepEqual(resolveConfig(config).seo, seo)
})

test('invalid SEO options report the exact field before runtime', () => {
  for (const [seo, field] of [
    [null, 'seo'],
    [[], 'seo'],
    [{ typo: true }, 'seo.typo'],
    [{ authors: [{ name: '' }] }, 'seo.authors[0].name'],
    [{ authors: [{ name: 'Team', url: '#' }] }, 'seo.authors[0].url'],
    [{ keywords: 'docs' }, 'seo.keywords'],
    [{ keywords: [1] }, 'seo.keywords[0]'],
    [{ icons: { icon: 'data:image/svg+xml,bad' } }, 'seo.icons.icon'],
    [{ manifest: '//example.com/manifest' }, 'seo.manifest'],
    [{ robots: { index: true, follow: true } }, 'seo.robots'],
    [{ openGraph: { url: 'https://example.com' } }, 'seo.openGraph.url'],
    [{ openGraph: { type: 'article' } }, 'seo.openGraph.type'],
    [
      { openGraph: { images: [{ url: '/og.png', width: -1 }] } },
      'seo.openGraph.images[0].width',
    ],
    [{ twitter: { card: 'invalid' } }, 'seo.twitter.card'],
    [{ twitter: { images: ['javascript:alert(1)'] } }, 'seo.twitter.images[0]'],
  ]) {
    assert.throws(
      () => resolveConfig({ site: { name: 'Docs' }, seo }),
      (error) => {
        assert.equal(error.name, 'RdxConfigError')
        assert.ok(error.message.includes(field), error.message)
        return true
      }
    )
  }
})
