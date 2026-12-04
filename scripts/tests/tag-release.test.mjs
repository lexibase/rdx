import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import test from 'node:test'

import {
  changelogSection,
  noteIntro,
  releaseBody,
  releaseCommits,
  releaseTitle,
  selectReleases,
  siteUrl,
  unwrap,
} from '../tag-release.mjs'

const manifest = (version) =>
  JSON.stringify({ version, packages: { '@lexibase/rdx': version } })

// A fake history: oldest first, as `git log --reverse` lists it.
function fakeGit(history) {
  return (args) => {
    if (args[0] === 'log')
      return history
        .map(([sha]) => sha)
        .reverse()
        .reverse()
        .join('\n')
    const [sha] = args[1].split(':')
    const content = history.find(([entry]) => entry === sha)?.[1]
    if (content === undefined) throw new Error('missing')
    return content
  }
}

test('each version maps to the commit that first prepared it', () => {
  const releases = releaseCommits(
    fakeGit([
      ['a1', manifest('5.0.0')],
      ['b2', manifest('5.0.1')],
      // A later commit that touches the manifest keeps the first commit.
      ['c3', manifest('5.0.1')],
      ['d4', '{ broken'],
      ['e5', manifest('5.1.0')],
    ])
  )
  assert.deepEqual(
    [...releases].map(([version, { sha }]) => [version, sha]),
    [
      ['5.0.0', 'a1'],
      ['5.0.1', 'b2'],
      ['5.1.0', 'e5'],
    ]
  )
})

test('only published versions are selected and the newest is the latest', () => {
  const releases = releaseCommits(
    fakeGit([
      ['a1', manifest('5.0.0')],
      ['b2', manifest('5.10.0')],
      ['c3', manifest('5.9.0')],
      ['d4', manifest('6.0.0')],
    ])
  )
  const published = ['5.0.0', '5.9.0', '5.10.0']
  assert.deepEqual(
    selectReleases(releases, published, 'all').map(
      ({ version, latest }) => `${version}${latest ? ' latest' : ''}`
    ),
    ['5.0.0', '5.9.0', '5.10.0 latest']
  )
  assert.equal(selectReleases(releases, published, '5.9.0')[0].latest, false)
  assert.throws(
    () => selectReleases(releases, published, '6.0.0'),
    /not on npm/
  )
  assert.throws(
    () => selectReleases(releases, published, '4.0.0'),
    /not in release-manifest/
  )
})

test('a public note gives the title, introduction and a link to the site', () => {
  const note = noteIntro(`---
version: '9.1.0'
date: '2026-12-04'
title: 'Faster pages'
---

Pages load faster. See the
[guide](/docs/9.1.0/speed).

## Details

Not part of the introduction.
`)
  assert.equal(releaseTitle('9.1.0', note), 'RDX 9.1.0 — Faster pages')
  assert.equal(
    releaseBody({
      version: '9.1.0',
      packages: { '@lexibase/rdx-ui': '5.1.0', '@lexibase/rdx': '9.1.0' },
      note,
      changelog: 'ignored',
    }),
    `Pages load faster. See the [guide](${siteUrl}/docs/9.1.0/speed).

Read the full release note: ${siteUrl}/changelog#v9.1.0

## Packages

| Package | Version |
| --- | --- |
| [\`@lexibase/rdx\`](https://www.npmjs.com/package/@lexibase/rdx/v/9.1.0) | 9.1.0 |
| [\`@lexibase/rdx-ui\`](https://www.npmjs.com/package/@lexibase/rdx-ui/v/5.1.0) | 5.1.0 |
`
  )
})

test('a release without a note uses its CHANGELOG.md section', () => {
  const changelog = `# Changelog

## Unreleased

## 9.0.1 — Prepared

- Fix a long
  wrapped item.
- Fix another.

## 9.0.0 — Prepared

- Older.
`
  const section = changelogSection(changelog, '9.0.1')
  assert.equal(section, '- Fix a long\n  wrapped item.\n- Fix another.')
  assert.equal(releaseTitle('9.0.1', undefined), 'RDX 9.0.1')
  assert.match(
    releaseBody({
      version: '9.0.1',
      packages: { '@lexibase/rdx': '9.0.1' },
      changelog: section,
    }),
    /^- Fix a long wrapped item\.\n- Fix another\.\n\n## Packages\n/
  )
  assert.equal(changelogSection(changelog, '8.0.0'), '')
})

test('unwrapping joins paragraph lines but keeps lists, tables and code', () => {
  assert.equal(
    unwrap(
      'One\ntwo.\n\n- a\n  b\n- c\n\n| x |\n| y |\n\n```sh\nkeep\nlines\n```'
    ),
    'One two.\n\n- a b\n- c\n\n| x |\n| y |\n\n```sh\nkeep\nlines\n```'
  )
})

test('RDX callouts become GitHub alerts with a bold title', () => {
  assert.equal(
    unwrap('> [!WARNING] Read this first\n> One long\n> line.\n\nAfter.'),
    '> [!WARNING]\n> **Read this first**\n> One long line.\n\nAfter.'
  )
  assert.equal(unwrap('> Plain\n> quote.'), '> Plain quote.')
})

test('every public release note gives its GitHub Release a title', async () => {
  const directory = new URL('../../apps/web/changelog/', import.meta.url)
  for (const file of await readdir(directory)) {
    const note = noteIntro(await readFile(new URL(file, directory), 'utf8'))
    assert.ok(note.title, `${file} has a title`)
    assert.ok(note.intro, `${file} has an introduction`)
    assert.doesNotMatch(note.intro, /^## /m)
  }
})
