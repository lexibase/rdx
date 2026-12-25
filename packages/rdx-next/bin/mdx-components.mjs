import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'

const componentsFile = 'components/mdx.tsx'
/** Copy of the project's components inside a published edition. */
const editionFolder = '_components'

/** Edition file with its own components, relative to the project. */
export function editionComponents(rootDir, source) {
  const file = `${source.docsDir.split(path.sep).join('/')}/${editionFolder}/${componentsFile}`
  return existsSync(path.join(rootDir, file)) ? file : undefined
}

/** Names exported by a components/mdx.tsx, without running it. */
function exportedNames(ts, rootDir, name, reserved) {
  const file = ts.createSourceFile(
    name,
    readFileSync(path.join(rootDir, name), 'utf8'),
    ts.ScriptTarget.Latest,
    true
  )
  const names = new Set()
  function fail(node, message) {
    const { line } = file.getLineAndCharacterOfPosition(node.getStart(file))
    throw new Error(`${name}:${line + 1}: ${message}`)
  }
  function add(node) {
    const { text } = node
    if (text === 'default')
      fail(node, 'Export components by name, e.g. export { PriceTable }.')
    if (!/^\p{Lu}/u.test(text))
      fail(
        node,
        `Component names start with a capital letter. Rename or stop exporting "${text}".`
      )
    if (reserved.has(text))
      fail(
        node,
        `"${text}" is already an RDX component. Export yours with another name.`
      )
    names.add(text)
  }
  function binding(node) {
    if (ts.isIdentifier(node)) add(node)
    else
      for (const element of node.elements)
        if (ts.isBindingElement(element)) binding(element.name)
  }
  for (const statement of file.statements) {
    if (ts.isExportAssignment(statement))
      fail(statement, 'Export components by name, e.g. export { PriceTable }.')
    if (ts.isExportDeclaration(statement)) {
      if (statement.isTypeOnly) continue
      if (!statement.exportClause)
        fail(
          statement,
          'List each component, e.g. export { PriceTable } from "./price-table", instead of export *.'
        )
      if (ts.isNamespaceExport(statement.exportClause))
        add(statement.exportClause.name)
      else
        for (const element of statement.exportClause.elements)
          if (!element.isTypeOnly) add(element.name)
      continue
    }
    const modifiers = ts.canHaveModifiers(statement)
      ? (ts.getModifiers(statement) ?? [])
      : []
    const has = (kind) => modifiers.some((modifier) => modifier.kind === kind)
    if (
      !has(ts.SyntaxKind.ExportKeyword) ||
      ts.isInterfaceDeclaration(statement) ||
      ts.isTypeAliasDeclaration(statement)
    )
      continue
    if (has(ts.SyntaxKind.DefaultKeyword))
      fail(statement, 'Export components by name, without default.')
    if (ts.isVariableStatement(statement))
      for (const { name } of statement.declarationList.declarations)
        binding(name)
    else if (statement.name) add(statement.name)
  }
  return names
}

const extensions = ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', '.json']

function resolveImport(from, specifier) {
  const base = path.resolve(path.dirname(from), specifier)
  const candidates = [
    base,
    // TypeScript sources may be imported with their compiled extension.
    ...(/\.[mc]?jsx?$/.test(base)
      ? ['.tsx', '.ts'].map((extension) =>
          base.replace(/\.[mc]?jsx?$/, extension)
        )
      : []),
    ...extensions.map((extension) => base + extension),
    ...extensions.map((extension) => path.join(base, `index${extension}`)),
  ]
  return candidates.find((file) =>
    statSync(file, { throwIfNoEntry: false })?.isFile()
  )
}

function localImports(ts, file, source) {
  if (file.endsWith('.css'))
    return [
      ...source.matchAll(
        /(?:@(?:import|reference)\s+(?:url\(\s*)?|url\(\s*)['"]?(\.{1,2}\/[^'")\s?#]+)/g
      ),
    ].map((match) => match[1])
  if (!/\.[mc]?[jt]sx?$/.test(file)) return []
  return [
    ...ts
      .preProcessFile(source, true, true)
      .importedFiles.map(({ fileName }) => fileName),
    ...[...source.matchAll(/new URL\(\s*['"](\.[^'"]+)['"]/g)].map(
      (match) => match[1]
    ),
  ].filter((specifier) => {
    if (specifier.startsWith('#'))
      throw new Error(
        `${file} imports "${specifier}". Use a relative path, so the published edition keeps its own copy of the file.`
      )
    return /^\.{1,2}(?:\/|$)/.test(specifier)
  })
}

/** components/mdx.tsx and every project file it needs, directly or not. */
function componentFiles(ts, rootDir) {
  const root = realpathSync(rootDir)
  const files = new Map()
  const pending = [path.join(root, componentsFile)]
  while (pending.length) {
    const file = pending.pop()
    const relative = path.relative(root, realpathSync(file))
    if (relative.startsWith('..') || path.isAbsolute(relative))
      throw new Error(
        `${file} is outside the project. Move files used by ${componentsFile} into the project before publishing an edition.`
      )
    const name = relative.split(path.sep).join('/')
    if (files.has(name) || name.split('/').includes('node_modules')) continue
    if (/\.mdx?$/.test(name))
      throw new Error(
        `${componentsFile} uses ${name}. Components in a published edition cannot import documents.`
      )
    const content = readFileSync(file)
    files.set(name, content)
    for (const specifier of localImports(ts, name, content.toString('utf8'))) {
      const target = resolveImport(file, specifier)
      if (!target)
        throw new Error(`${name} imports "${specifier}", which does not exist.`)
      pending.push(target)
    }
  }
  return files
}

/** Component names per edition, read from the project's and the editions' files. */
export async function readMdxComponents(project, builtIn) {
  const { rootDir } = project
  const { default: ts } = await import('typescript')
  const reserved = new Set(builtIn)
  const live = existsSync(path.join(rootDir, componentsFile))
    ? exportedNames(ts, rootDir, componentsFile, reserved)
    : []
  const current = new Set([...builtIn, ...live])
  const editions = new Map()
  for (const source of project.sources) {
    if (source.version === undefined || source.redirectTo !== undefined)
      continue
    const file = editionComponents(rootDir, source)
    editions.set(
      source.id,
      // RDX may add a component with the same name after the edition: keep it.
      new Set([
        ...builtIn,
        ...(file ? exportedNames(ts, rootDir, file, new Set()) : []),
      ])
    )
  }
  return (source) => (source && editions.get(source.id)) ?? current
}

/** Point the generated pages at the project's components. */
export async function prepareMdxComponents(rootDir, runtimeDirectory) {
  // The template, copied before this, covers projects without the file.
  if (existsSync(path.join(rootDir, componentsFile)))
    await writeFile(
      path.join(runtimeDirectory, 'rdx-mdx.ts'),
      `import * as components from '../${componentsFile.replace(/\.tsx$/, '')}'\n\nexport { components }\n`
    )
}

/**
 * Editions keep the components they were published with. The snapshot hook lets
 * the versioning plugin copy them in the same transaction as the pages.
 */
export async function withComponentSnapshot(project, builtIn) {
  const { rootDir, config } = project
  if (!existsSync(path.join(rootDir, componentsFile))) return config
  const { default: ts } = await import('typescript')
  return {
    ...config,
    plugins: [
      ...config.plugins,
      {
        name: 'rdx-mdx-components',
        apiVersion: 1,
        snapshot({ snapshotDir }) {
          exportedNames(ts, rootDir, componentsFile, new Set(builtIn))
          return {
            files: [...componentFiles(ts, rootDir)].map(([name, content]) => ({
              filename: `${snapshotDir}/${editionFolder}/${name}`,
              content,
            })),
          }
        },
      },
    ],
  }
}
