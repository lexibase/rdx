import path from 'node:path'

import {
  getContentSources,
  getDocsIndex,
  getDocument,
  getTranslationSourceHash,
  writeTranslationSourceHash,
} from '@lexibase/rdx-core'

export const translationMarkUsage = 'Usage: rdx i18n mark <file...> | --all'

/** Live translated pages, each with the primary page of the same route. */
function liveTranslations(project) {
  const pages = []
  for (const source of getContentSources(project)) {
    if (source.id !== 'current' || source.fallbackOnly) continue
    if (!source.fallbackDocsDir) continue
    const docsDir = path.resolve(project.rootDir, source.docsDir)
    const fallbackDocsDir = path.resolve(
      project.rootDir,
      source.fallbackDocsDir
    )
    for (const category of getDocsIndex({ docsDir }))
      for (const page of category.pages) {
        const primary = getDocument(page.slug, { docsDir: fallbackDocsDir })
        if (primary)
          pages.push({ file: path.resolve(page.sourcePath), primary })
      }
  }
  return pages
}

/**
 * Record that translated pages match their primary page as it is now, so the
 * outdated-translation notice stays away until the primary page changes again.
 */
export function markTranslations(project, args) {
  const all = args.includes('--all')
  const files = args.filter((arg) => arg !== '--all')
  if (args.some((arg) => arg.startsWith('-') && arg !== '--all'))
    throw new Error(translationMarkUsage)
  if (all === files.length > 0) throw new Error(translationMarkUsage)
  if (!project.localization)
    throw new Error(
      'rdx i18n mark needs the languages plugin. Run "rdx add i18n" first.'
    )

  const translations = liveTranslations(project)
  let selected = translations
  if (!all) {
    const byFile = new Map(translations.map((entry) => [entry.file, entry]))
    selected = files.map((file) => {
      const entry = byFile.get(path.resolve(project.rootDir, file))
      if (!entry)
        throw new Error(
          `${file} is not a translated page in locale/<language>/docs/ with a primary-language counterpart.`
        )
      return entry
    })
  }

  const relative = (file) =>
    path.relative(project.rootDir, file).split(path.sep).join('/')
  let changed = 0
  for (const { file, primary } of selected)
    if (writeTranslationSourceHash(file, getTranslationSourceHash(primary))) {
      changed++
      console.log(`Marked ${relative(file)} as up to date.`)
    }
  console.log(
    changed
      ? `${changed} ${changed === 1 ? 'translation' : 'translations'} marked as up to date.`
      : 'Every selected translation was already marked as up to date.'
  )
}
