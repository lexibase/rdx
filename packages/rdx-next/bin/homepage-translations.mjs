import { randomUUID } from 'node:crypto'
import {
  lstat,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'

const sourceFile = 'components/home.tsx'
const metadataKey = '$metadata'

function missingFile(error) {
  return error.code === 'ENOENT' || error.code === 'ENOTDIR'
}

async function readOptional(file) {
  try {
    return await readFile(file, 'utf8')
  } catch (error) {
    if (!missingFile(error)) throw error
  }
}

const templates = 'https://rdx-tool.vercel.app/templates'

export async function hasHomepage(rootDir) {
  return (await readOptional(path.join(rootDir, sourceFile))) !== undefined
}

export const missingHomepage = `homepage is on, but ${sourceFile} does not exist. Create it, or start from a template: ${templates}`

function hasDefaultExport(ts, file) {
  return file.statements.some(
    (statement) =>
      (ts.isExportAssignment(statement) && !statement.isExportEquals) ||
      (ts.canHaveModifiers(statement) &&
        ts
          .getModifiers(statement)
          ?.some(({ kind }) => kind === ts.SyntaxKind.DefaultKeyword)) ||
      (ts.isExportDeclaration(statement) &&
        statement.exportClause &&
        ts.isNamedExports(statement.exportClause) &&
        statement.exportClause.elements.some(
          ({ name }) => name.text === 'default'
        ))
  )
}

async function sourcePhrases(rootDir, report) {
  const source = await readOptional(path.join(rootDir, sourceFile))
  if (source === undefined) throw new Error(missingHomepage)
  const { default: ts } = await import('typescript')
  const file = ts.createSourceFile(
    sourceFile,
    source,
    ts.ScriptTarget.Latest,
    true
  )
  if (!hasDefaultExport(ts, file))
    throw new Error(
      `${sourceFile} must export its component as default, e.g. export default function Home().`
    )
  // A function such as t cannot cross into a client component.
  let client = false
  for (const statement of file.statements) {
    if (
      !ts.isExpressionStatement(statement) ||
      !ts.isStringLiteral(statement.expression)
    )
      break
    if (statement.expression.text === 'use client') client = true
  }
  const phrases = new Set()
  const warnings = []
  const passedOn =
    't is passed on or renamed; phrases translated elsewhere are left out of the translation report'
  const needsLiteral =
    't() needs a literal phrase; this call is left out of the translation report'
  function warn(node, message) {
    const { line } = file.getLineAndCharacterOfPosition(node.getStart(file))
    warnings.push({ line: line + 1, message })
  }

  // Bind identifiers within this file so an unrelated or shadowed t is ignored.
  const options = { noLib: true, noResolve: true, types: [] }
  const program = ts.createProgram([sourceFile], options, {
    ...ts.createCompilerHost(options),
    getSourceFile: (name) => (name === sourceFile ? file : undefined),
  })
  const checker = program.getTypeChecker()
  const bindings = new Set()
  function findBindings(node) {
    if (
      ts.isBindingElement(node) &&
      ts.isObjectBindingPattern(node.parent) &&
      ts.isIdentifier(node.name)
    ) {
      const key = node.propertyName ?? node.name
      if (ts.isStringLiteralLike(key) || ts.isIdentifier(key)) {
        if (key.text === 't') {
          if (node.name.text === 't')
            bindings.add(checker.getSymbolAtLocation(node.name))
          else warn(node, passedOn)
        }
      }
    }
    ts.forEachChild(node, findBindings)
  }
  findBindings(file)

  function visit(node) {
    if (ts.isIdentifier(node) && node.text === 't') {
      const parent = node.parent
      const symbol = ts.isShorthandPropertyAssignment(parent)
        ? checker.getShorthandAssignmentValueSymbol(parent)
        : checker.getSymbolAtLocation(node)
      if (
        symbol &&
        bindings.has(symbol) &&
        !ts.isBindingElement(parent) &&
        !ts.isTypeQueryNode(parent)
      ) {
        if (ts.isCallExpression(parent) && parent.expression === node) {
          const [argument] = parent.arguments
          if (parent.arguments.length === 1 && ts.isStringLiteralLike(argument))
            phrases.add(argument.text)
          else warn(node, needsLiteral)
        } else warn(node, passedOn)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  if (report) {
    for (const { line, message } of warnings.sort((a, b) => a.line - b.line))
      console.warn(`[RDX] ${sourceFile}:${line}: ${message}`)
  }
  phrases.delete(metadataKey)
  if (client && (phrases.size || warnings.length))
    throw new Error(
      `${sourceFile} uses t, which only works in a Server Component. Move 'use client' into interactive child components.`
    )
  return { phrases, warnings, client }
}

function parseCatalog(raw) {
  const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new Error('Expected a JSON object.')
  return parsed
}

export async function syncHomepageTranslations(project) {
  const { rootDir, config } = project
  const locales = project.sources.find((source) => source.id === 'current')
    ?.localization?.locales
  if (!locales)
    throw new Error('Enable the i18n plugin before running rdx i18n sync.')
  if (!config.homepage)
    throw new Error('Set homepage to true before running rdx i18n sync.')

  const { phrases } = await sourcePhrases(rootDir, true)
  if (!phrases.size) {
    console.log(`[RDX] No literal homepage phrases found in ${sourceFile}.`)
    return
  }
  const root = await realpath(rootDir)
  const updates = []
  for (const { folder } of locales) {
    if (!folder) continue
    const file = `locale/${folder}/home.json`
    const directory = await realpath(path.join(root, 'locale', folder))
    const relative = path.relative(root, directory)
    if (
      !relative ||
      relative === '..' ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    )
      throw new Error(`${file} must remain inside the project.`)
    const target = path.join(directory, 'home.json')
    const info = await lstat(target).catch((error) => {
      if (!missingFile(error)) throw error
    })
    if (info && !info.isFile())
      throw new Error(`${file} must be a regular file.`)
    const raw = info ? await readFile(target, 'utf8') : undefined
    let messages = {}
    if (raw !== undefined) {
      try {
        messages = parseCatalog(raw)
      } catch {
        throw new Error(
          `Cannot sync ${file}: expected a JSON object of homepage phrases.`
        )
      }
    }
    const missing = [...phrases].filter(
      (phrase) => !Object.hasOwn(messages, phrase)
    )
    if (missing.length)
      updates.push({
        file,
        target,
        info,
        raw,
        count: missing.length,
        messages: Object.fromEntries([
          ...Object.entries(messages),
          ...missing.map((phrase) => [phrase, '']),
        ]),
      })
  }

  for (const { file, target, info, raw, count, messages } of updates) {
    const content = JSON.stringify(messages, null, 2) + '\n'
    if (raw === undefined) {
      await writeFile(target, content, { flag: 'wx' })
    } else {
      const temporary = `${target}.${randomUUID()}.tmp`
      try {
        await writeFile(temporary, content, { flag: 'wx', mode: info.mode })
        if (
          !(await lstat(target)).isFile() ||
          (await readFile(target, 'utf8')) !== raw
        )
          throw new Error(
            `${file} changed during sync. Run rdx i18n sync again.`
          )
        await rename(temporary, target)
      } finally {
        await rm(temporary, { force: true })
      }
    }
    console.log(
      `[RDX] ${file}: added ${count} ${count === 1 ? 'phrase' : 'phrases'}.`
    )
  }
  if (!updates.length) console.log('[RDX] Homepage catalogs are up to date.')
}

export async function readHomepageTranslations(
  project,
  { report = false } = {}
) {
  const { rootDir, localization } = project
  const { phrases, warnings, client } = await sourcePhrases(rootDir, report)
  const catalogs = []
  for (const locale of localization?.locales ?? []) {
    if (!locale.folder) continue
    const file = `locale/${locale.folder}/home.json`
    const raw = await readOptional(path.join(rootDir, file))
    let messages = {}
    if (raw !== undefined) {
      try {
        messages = parseCatalog(raw)
        catalogs.push({ file, locale: locale.path })
      } catch {
        console.warn(
          `[RDX] ${file}: expected a JSON object of homepage phrases. Using the primary text.`
        )
      }
    }
    if (!report) continue
    for (const phrase of phrases) {
      if (
        !Object.hasOwn(messages, phrase) ||
        typeof messages[phrase] !== 'string' ||
        !messages[phrase].trim()
      )
        console.warn(
          `[RDX] ${file}: missing translation for ${JSON.stringify(phrase)}`
        )
    }
    // An unrecognized call may use any of the remaining keys.
    if (!warnings.length) {
      for (const phrase of Object.keys(messages)) {
        if (phrase !== metadataKey && !phrases.has(phrase))
          console.warn(
            `[RDX] ${file}: orphaned translation for ${JSON.stringify(phrase)}`
          )
      }
    }
  }
  // Without t, the component translates itself from its lang prop, if at all.
  return {
    catalogs,
    phrases,
    client,
    translatesItself: !phrases.size && !warnings.length,
  }
}

export async function prepareHomepageTranslations(
  runtime,
  { catalogs, phrases, client, translatesItself }
) {
  const imports = catalogs.map(
    ({ file }, index) =>
      `import messages${index} from ${JSON.stringify(`../${file}`)}`
  )
  const entries = catalogs.map(
    ({ locale }, index) => `  [${JSON.stringify(locale)}, messages${index}],`
  )
  await writeFile(
    path.join(runtime, 'rdx-home.ts'),
    `import component from '../components/home'
${imports.join('\n')}

const catalogs = new Map<string, Record<string, unknown>>([
${entries.join('\n')}
])

const phrases: string[] = ${JSON.stringify([...phrases])}

export function getHomepageTranslation(locale?: string) {
  return { component, client: ${client}, messages: locale ? catalogs.get(locale) : undefined }
}

export function getHomepageSeo(locale?: string) {
  const translatedLocales = new Set<string>()
  for (const [path, catalog] of catalogs) {
    if (phrases.some((phrase) => {
      const text = Object.hasOwn(catalog, phrase) ? catalog[phrase] : undefined
      return typeof text === 'string' && text.trim() && text.trim() !== phrase.trim()
    })) translatedLocales.add(path)
  }
  return { translatesItself: ${translatesItself}, translatedLocales, metadata: locale ? catalogs.get(locale)?.${metadataKey} : undefined }
}
`
  )
}
