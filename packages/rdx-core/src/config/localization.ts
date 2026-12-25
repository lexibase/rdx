import fs from 'node:fs'
import path from 'node:path'
import type { RdxLocale, RdxLocalization } from '@lexibase/rdx-types'
import { RdxConfigError } from './error'

function fail(message: string): never {
  throw new RdxConfigError(`localization: ${message}`)
}

function languageTag(value: unknown): string {
  if (typeof value !== 'string') fail('locale code must be a language tag.')
  try {
    return Intl.getCanonicalLocales(value)[0] ?? fail('empty locale code.')
  } catch {
    return fail(`invalid language tag "${value}".`)
  }
}

/** The language's own name, such as "Português (Brasil)", from the runtime's CLDR data. */
function languageName(code: string) {
  try {
    const name = new Intl.DisplayNames([code], { type: 'language' }).of(code)!
    return name[0]!.toLocaleUpperCase(code) + name.slice(1)
  } catch {
    // Valid tags with extensions need not have a display name.
    return code
  }
}

function contribution(value: unknown) {
  if (value === undefined) return {}
  const url = typeof value === 'string' ? URL.parse(value) : null
  if (
    !url ||
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    fail('contributionUrl must be an absolute HTTP(S) URL without credentials.')
  return { contributionUrl: value as string }
}

/** Validate language identities without depending on live filesystem trees. */
export function normalizeLocalization(
  input: unknown,
  language: string
): RdxLocalization {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    fail('expected an object.')
  const value = input as Record<string, unknown>
  if (
    Object.keys(value).some(
      (key) => !['locales', 'contributionUrl'].includes(key)
    ) ||
    !Array.isArray(value.locales)
  )
    fail('expected a locales list, such as ["pt-BR", "es-ES"].')
  const primary = languageTag(language)
  const seen = new Set<string>()
  const locales: RdxLocale[] = []
  for (const item of value.locales as unknown[]) {
    const entry =
      typeof item === 'string'
        ? { code: item }
        : item && typeof item === 'object' && !Array.isArray(item)
          ? (item as Record<string, unknown>)
          : fail(
              'each locale must be a language tag, or an object with code and label.'
            )
    const code = languageTag(entry.code)
    const path = code.toLowerCase()
    if ('folder' in entry)
      fail(
        code === primary || entry.folder === path
          ? `remove folder from ${code}. Translations live in locale/<language tag in lower case>/.`
          : `folder was removed in RDX 8. Rename locale/${String(entry.folder)}/ to locale/${path}/ and remove folder from ${code}. URLs do not change.`
      )
    if (Object.keys(entry).some((key) => !['code', 'label'].includes(key)))
      fail('unknown locale option.')
    if (['docs', 'rdx-search', 'api'].includes(path) || seen.has(path))
      fail(`duplicate or reserved locale "${code}".`)
    seen.add(path)
    const { label = languageName(code) } = entry as { label?: unknown }
    if (typeof label !== 'string' || !label.trim())
      return fail(`the label of ${code} must be a non-empty string.`)
    locales.push({
      code,
      path,
      label,
      ...(code === primary ? {} : { folder: path }),
    })
  }
  if (!seen.has(primary.toLowerCase()))
    locales.unshift({
      code: primary,
      path: primary.toLowerCase(),
      label: languageName(primary),
    })
  if (locales.length < 2)
    fail(`locales must list a language besides the primary one, ${primary}.`)
  return {
    defaultLocale: primary,
    locales,
    ...contribution(value.contributionUrl),
  }
}

/** Languages recorded with a published edition, which may name older folders. */
export function readFrozenLocales(
  input: unknown,
  language: string
): RdxLocalization {
  const primary = languageTag(language)
  if (!Array.isArray(input) || input.length < 2)
    return fail('expected the recorded languages.')
  const seen = new Set<string>()
  const locales = input.map((item): RdxLocale => {
    if (!item || typeof item !== 'object' || Array.isArray(item))
      return fail('each recorded locale must be an object.')
    const {
      code: tag,
      label,
      folder,
      ...rest
    } = item as Record<string, unknown>
    const code = languageTag(tag)
    const path = code.toLowerCase()
    if (
      Object.keys(rest).length ||
      seen.has(path) ||
      typeof label !== 'string' ||
      !label.trim()
    )
      return fail(`invalid recorded locale ${code}.`)
    seen.add(path)
    if (code === primary) {
      if (folder !== undefined) fail('the primary language always uses docs/.')
      return { code, path, label }
    }
    const directory = folder ?? path
    if (
      typeof directory !== 'string' ||
      !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(directory)
    )
      return fail(`unsafe folder for ${code}.`)
    return { code, path, label, folder: directory }
  })
  if (!seen.has(primary.toLowerCase()))
    fail(`recorded languages must include ${primary}.`)
  return { defaultLocale: primary, locales }
}

/**
 * Folder with one edition's translation. RDX 7 projects could name it freely;
 * once renamed to the language tag, the recorded name no longer exists.
 */
export function editionLocaleFolder(
  rootDir: string,
  locale: RdxLocale,
  version: string
) {
  const recorded = locale.folder!
  return recorded !== locale.path &&
    fs.existsSync(
      path.resolve(
        /* turbopackIgnore: true */ rootDir,
        'locale',
        recorded,
        'versioned_docs',
        `version-${version}`
      )
    )
    ? recorded
    : locale.path
}

export function resolveLocalization(
  input: unknown,
  language: string,
  rootDir: string,
  command: string
) {
  const localization = normalizeLocalization(input, language)
  for (const locale of localization.locales) {
    if (!locale.folder) continue
    const directory = path.resolve(
      /* turbopackIgnore: true */ rootDir,
      'locale',
      locale.folder,
      'docs'
    )
    if (!fs.existsSync(/* turbopackIgnore: true */ directory)) {
      if (command === 'runtime' || command === 'start') continue
      throw new RdxConfigError(
        `localization: missing locale/${locale.folder}/docs/. Create it before enabling ${locale.code}.`
      )
    }
    if (!fs.statSync(/* turbopackIgnore: true */ directory).isDirectory())
      throw new RdxConfigError(
        `localization: locale/${locale.folder}/docs/ must be a directory.`
      )
    const relative = path.relative(
      fs.realpathSync(/* turbopackIgnore: true */ rootDir),
      fs.realpathSync(/* turbopackIgnore: true */ directory)
    )
    if (
      relative === '..' ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    )
      throw new RdxConfigError(
        `localization: locale ${locale.code} must remain inside the project.`
      )
  }
  return localization
}
