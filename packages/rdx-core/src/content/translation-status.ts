import { createHash } from 'node:crypto'
import fs from 'node:fs'

import { parseStaticDocument } from './static-source'
import { getDocument } from './index'
import type { RdxDocument } from '@lexibase/rdx-types'

/** Frontmatter field where a translation records the primary page it matches. */
export const translationSourceField = 'sourceHash'

const hashPattern = /^[0-9a-f]{12}$/

function normalize(value: unknown) {
  return typeof value === 'string'
    ? value
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => line.trimEnd())
        .join('\n')
        .trim()
    : ''
}

/**
 * Fingerprint of what readers see in a primary page: its title, description
 * and body. Line endings and trailing spaces do not count as changes.
 */
export function getTranslationSourceHash(
  document: Pick<RdxDocument, 'content' | 'frontmatter'>
) {
  return createHash('sha256')
    .update(
      [
        normalize(document.frontmatter.title),
        normalize(document.frontmatter.description),
        normalize(document.content),
      ].join('\0')
    )
    .digest('hex')
    .slice(0, 12)
}

export type TranslationStatus =
  /** The page has no recorded source, so RDX cannot compare it. */
  | { state: 'untracked' }
  | { state: 'current'; sourcePath: string }
  | { state: 'outdated'; sourcePath: string; sourceHash: string }

/** Compare a translated page with the primary page of the same route. */
export function getTranslationStatus(
  document: RdxDocument,
  fallbackDocsDir: string
): TranslationStatus {
  const recorded = document.frontmatter[translationSourceField]
  if (typeof recorded !== 'string' || !hashPattern.test(recorded))
    return { state: 'untracked' }
  const source = getDocument(document.slug, { docsDir: fallbackDocsDir })
  if (!source) return { state: 'untracked' }
  const sourceHash = getTranslationSourceHash(source)
  return sourceHash === recorded
    ? { state: 'current', sourcePath: source.sourcePath }
    : { state: 'outdated', sourcePath: source.sourcePath, sourceHash }
}

/**
 * Record `hash` in the frontmatter of a translated file, keeping the rest of
 * the file and its line endings as they are.
 */
export function writeTranslationSourceHash(file: string, hash: string) {
  if (!hashPattern.test(hash)) throw new Error(`Invalid source hash "${hash}".`)
  const text = fs.readFileSync(/* turbopackIgnore: true */ file, 'utf8')
  // Validate the frontmatter the same way pages are read before editing it.
  parseStaticDocument(text)
  const bom = text.startsWith('﻿') ? '﻿' : ''
  const body = text.slice(bom.length)
  const eol = body.includes('\r\n') ? '\r\n' : '\n'
  // Quoted: YAML would read a hash made only of digits as a number.
  const line = `${translationSourceField}: '${hash}'`
  const opening = /^---[ \t]*\r?\n/.exec(body)
  let next: string
  if (!opening) next = `---${eol}${line}${eol}---${eol}${eol}${body}`
  else {
    const rest = body.slice(opening[0].length)
    const closing = /^---[ \t]*\r?$/m.exec(rest)
    if (!closing)
      throw new Error(`${file} has frontmatter without a closing "---" line.`)
    const yaml = rest.slice(0, closing.index)
    const field = new RegExp(`^${translationSourceField}:[^\r\n]*`, 'm')
    const updated = field.test(yaml)
      ? yaml.replace(field, line)
      : `${yaml}${line}${eol}`
    next = opening[0] + updated + rest.slice(closing.index)
  }
  if (next !== body) fs.writeFileSync(file, bom + next)
  return next !== body
}
