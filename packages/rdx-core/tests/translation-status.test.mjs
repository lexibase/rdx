import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import {
  getDocument,
  getTranslationSourceHash,
  getTranslationStatus,
  writeTranslationSourceHash,
} from '../dist/index.js'

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'rdx-translation-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const primary = path.join(root, 'docs')
  const translated = path.join(root, 'locale/pt-br/docs')
  await mkdir(primary, { recursive: true })
  await mkdir(translated, { recursive: true })
  return { primary, translated }
}

test('the source hash ignores line endings, trailing spaces and other frontmatter', () => {
  const base = getTranslationSourceHash({
    content: '\nHello.\n',
    frontmatter: { title: 'Intro' },
  })
  assert.match(base, /^[0-9a-f]{12}$/)
  assert.equal(
    getTranslationSourceHash({
      content: 'Hello.  \r\n\r\n',
      frontmatter: { title: 'Intro', order: 4 },
    }),
    base
  )
  for (const changed of [
    { content: 'Hello!', frontmatter: { title: 'Intro' } },
    { content: 'Hello.', frontmatter: { title: 'Introduction' } },
    { content: 'Hello.', frontmatter: { title: 'Intro', description: 'New' } },
  ])
    assert.notEqual(getTranslationSourceHash(changed), base)
})

test('a translation is untracked, current or outdated against its primary page', async (t) => {
  const { primary, translated } = await fixture(t)
  await writeFile(path.join(primary, '01-intro.md'), '# Intro\n\nHello.\n')
  const file = path.join(translated, '01-intro.md')
  await writeFile(file, '\uFEFF# Introdução\n\nOlá.\n')
  const status = () =>
    getTranslationStatus(getDocument('intro', { docsDir: translated }), primary)

  assert.deepEqual(status(), { state: 'untracked' })
  const hash = getTranslationSourceHash(
    getDocument('intro', { docsDir: primary })
  )
  assert.equal(writeTranslationSourceHash(file, hash), true)
  assert.equal(
    await readFile(file, 'utf8'),
    `\uFEFF---\nsourceHash: '${hash}'\n---\n\n# Introdução\n\nOlá.\n`
  )
  assert.equal(writeTranslationSourceHash(file, hash), false)
  assert.equal(status().state, 'current')

  await writeFile(path.join(primary, '01-intro.md'), '# Intro\n\nHello!\n')
  const outdated = status()
  assert.equal(outdated.state, 'outdated')
  assert.equal(outdated.sourcePath, path.join(primary, '01-intro.md'))
  assert.notEqual(outdated.sourceHash, hash)

  // A hash made only of digits stays a string, and the field is replaced.
  writeTranslationSourceHash(file, '000000000000')
  assert.equal(
    await readFile(file, 'utf8'),
    `\uFEFF---\nsourceHash: '000000000000'\n---\n\n# Introdução\n\nOlá.\n`
  )
  assert.equal(status().state, 'outdated')

  // A translation whose primary page was removed cannot be compared.
  await rm(path.join(primary, '01-intro.md'))
  assert.deepEqual(status(), { state: 'untracked' })
})

test('writing the hash keeps CRLF frontmatter and rejects an unclosed block', async (t) => {
  const { translated } = await fixture(t)
  const file = path.join(translated, 'guide.md')
  await writeFile(
    file,
    '---\r\ntitle: Guia\r\nsourceHash: old\r\n---\r\nTexto\r\n'
  )
  writeTranslationSourceHash(file, 'abcdef012345')
  assert.equal(
    await readFile(file, 'utf8'),
    "---\r\ntitle: Guia\r\nsourceHash: 'abcdef012345'\r\n---\r\nTexto\r\n"
  )
  const broken = path.join(translated, 'broken.md')
  await writeFile(broken, '---\ntitle: Quebrado\n\nTexto\n')
  assert.throws(() => writeTranslationSourceHash(broken, 'abcdef012345'))
  assert.throws(() => writeTranslationSourceHash(file, 'not-a-hash'))
})
