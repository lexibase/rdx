import ts from 'typescript'
import { changelogPluginName as changelogPackage } from '@lexibase/rdx-core/config'

export const versioningPackage = '@lexibase/rdx-versioning'
export const i18nPackage = '@lexibase/rdx-i18n'
export { changelogPackage }
const versioning = {
  packageName: versioningPackage,
  name: 'versioning',
  label: 'Versioning',
}
const localization = { packageName: i18nPackage, name: 'i18n', label: 'i18n' }

export function activateVersioning(source) {
  return editPluginConfig(source, versioning)
}

export function activateChangelog(source) {
  return editPluginConfig(source, {
    packageName: changelogPackage,
    name: 'changelog',
    label: 'Changelog',
  })
}

export function inspectI18n(source) {
  return editPluginConfig(source, localization, '', true)
}

export function activateI18n(source, locales) {
  return editPluginConfig(
    source,
    localization,
    `{ locales: [${locales.map((code) => `'${code}'`).join(', ')}] }`
  )
}

function unwrap(node) {
  while (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node)
  )
    node = node.expression
  return node
}

// Edit only known literal shapes; never print/reconstruct the user's entire file.
function editPluginConfig(source, plugin, argument = '', inspect = false) {
  const { packageName, name: pluginName, label } = plugin
  const manual = `Cannot safely edit rdx.config.ts. Add "import { ${pluginName} } from '${packageName}'" and ${pluginName}(${pluginName === 'i18n' ? "{ locales: ['es-ES'] }" : ''}) to plugins manually, then run rdx prepare.`
  const file = ts.createSourceFile(
    'rdx.config.ts',
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  )
  if (file.parseDiagnostics.length) throw new Error(manual)
  const imports = file.statements.filter(ts.isImportDeclaration)
  const definitions = new Set()
  let factory
  for (const entry of imports) {
    const name = entry.moduleSpecifier.text
    const clause = entry.importClause
    if (!clause || clause.isTypeOnly) continue
    const bindings = clause.namedBindings
    if (bindings && ts.isNamedImports(bindings)) {
      for (const specifier of bindings.elements) {
        if (specifier.isTypeOnly) continue
        const imported = (specifier.propertyName ?? specifier.name).text
        if (
          [
            '@lexibase/rdx',
            '@lexibase/rdx-next',
            '@lexibase/rdx-core/config',
          ].includes(name) &&
          imported === 'defineConfig'
        )
          definitions.add(specifier.name.text)
        if (name === packageName && imported === pluginName) {
          if (factory) throw new Error(manual)
          factory = specifier.name.text
        }
      }
    } else if (
      bindings &&
      ts.isNamespaceImport(bindings) &&
      name === packageName
    ) {
      if (factory) throw new Error(manual)
      factory = `${bindings.name.text}.${pluginName}`
    }
  }
  const exports = file.statements.filter(ts.isExportAssignment)
  if (exports.length !== 1 || exports[0].isExportEquals) throw new Error(manual)
  let config = unwrap(exports[0].expression)
  if (ts.isCallExpression(config)) {
    if (
      !ts.isIdentifier(config.expression) ||
      !definitions.has(config.expression.text) ||
      config.arguments.length !== 1
    )
      throw new Error(manual)
    config = unwrap(config.arguments[0])
  }
  if (!ts.isObjectLiteralExpression(config)) throw new Error(manual)
  const properties = config.properties
  if (
    properties.some(
      (entry) =>
        !ts.isPropertyAssignment(entry) || ts.isComputedPropertyName(entry.name)
    )
  )
    throw new Error(manual)
  const pluginsProperties = properties.filter(
    (entry) => entry.name.text === 'plugins'
  )
  if (pluginsProperties.length > 1) throw new Error(manual)
  const plugins = pluginsProperties.length
    ? unwrap(pluginsProperties[0].initializer)
    : undefined
  if (
    plugins &&
    (!ts.isArrayLiteralExpression(plugins) ||
      plugins.elements.some(ts.isSpreadElement))
  )
    throw new Error(manual)
  if (plugins && factory) {
    const matches = plugins.elements.filter(
      (entry) =>
        ts.isCallExpression(unwrap(entry)) &&
        unwrap(entry).expression.getText(file) === factory
    )
    if (matches.length > 1)
      throw new Error(
        `${label} is configured more than once. Remove the duplicate plugin before retrying.`
      )
    if (matches.length === 1) return inspect ? { configured: true } : source
  }
  if (inspect) {
    const sites = properties.filter((entry) => entry.name.text === 'site')
    const site = sites.length === 1 ? unwrap(sites[0].initializer) : undefined
    if (
      !site ||
      !ts.isObjectLiteralExpression(site) ||
      site.properties.some(
        (entry) =>
          !ts.isPropertyAssignment(entry) ||
          ts.isComputedPropertyName(entry.name)
      )
    )
      throw new Error(manual)
    const languages = site.properties.filter(
      (entry) => entry.name.text === 'lang'
    )
    if (languages.length > 1) throw new Error(manual)
    const language = languages.length
      ? unwrap(languages[0].initializer)
      : undefined
    if (language && !ts.isStringLiteral(language)) throw new Error(manual)
    return { configured: false, lang: language?.text ?? 'en' }
  }
  const newline = source.includes('\r\n') ? '\r\n' : '\n'
  const edits = []
  if (!factory) {
    const identifiers = new Set()
    function visit(node) {
      if (ts.isIdentifier(node)) identifiers.add(node.text)
      ts.forEachChild(node, visit)
    }
    visit(file)
    factory = pluginName
    let suffix = 1
    const alias = `rdx${pluginName[0].toUpperCase()}${pluginName.slice(1)}`
    while (identifiers.has(factory)) factory = `${alias}${suffix++}`
    const specifier =
      factory === pluginName ? pluginName : `${pluginName} as ${factory}`
    let position = imports.length
      ? imports.at(-1).end
      : file.statements[0].getStart(file)
    if (!imports.length) {
      for (const statement of file.statements) {
        if (
          !ts.isExpressionStatement(statement) ||
          !ts.isStringLiteral(statement.expression)
        )
          break
        position = statement.end
      }
    }
    const declaration = `import { ${specifier} } from '${packageName}'`
    edits.push({
      position,
      // After an import or directive, the existing blank line still separates
      // the imports from the code; before the first statement, add one.
      text:
        position === file.statements[0].getStart(file)
          ? `${declaration}${newline}${newline}`
          : `${newline}${declaration}`,
    })
  }
  const lineOf = (position) => file.getLineAndCharacterOfPosition(position).line
  const indentation = (position) =>
    /^[ \t]*/.exec(
      source.slice(file.getLineStarts()[lineOf(position)], position)
    )[0]
  const call = (indent) =>
    `${factory}(${argument.replaceAll('\n', newline + indent)})`
  if (plugins) {
    const last = plugins.elements.at(-1)
    if (
      last &&
      lineOf(plugins.getStart(file)) !==
        lineOf(plugins.elements[0].getStart(file))
    ) {
      // One plugin per line: follow the indentation of the last one.
      const indent = indentation(last.getStart(file))
      edits.push(
        plugins.elements.hasTrailingComma
          ? {
              position: source.indexOf(',', last.end) + 1,
              text: `${newline}${indent}${call(indent)},`,
            }
          : {
              position: last.end,
              text: `,${newline}${indent}${call(indent)}`,
            }
      )
    } else
      edits.push({
        position: last ? last.end : plugins.getStart(file) + 1,
        text: `${last ? ', ' : ''}${call('')}`,
      })
  } else {
    const closing = config.end - 1
    const lineStart = file.getLineStarts()[lineOf(closing)]
    const last = properties.at(-1)
    const comma = properties.hasTrailingComma
      ? source.indexOf(',', last.end) + 1
      : undefined
    if (!last)
      edits.push({
        position: closing,
        text: `${newline}  plugins: [${call('  ')}],${newline}`,
      })
    else if (!source.slice(lineStart, closing).trim()) {
      // The closing brace has its own line: add the property above it.
      const indent = indentation(last.getStart(file))
      if (comma === undefined) edits.push({ position: last.end, text: ',' })
      edits.push({
        position: lineStart,
        text: `${indent}plugins: [${call(indent)}],${newline}`,
      })
    } else
      edits.push(
        comma === undefined
          ? { position: last.end, text: `, plugins: [${call('')}]` }
          : { position: comma, text: ` plugins: [${call('')}],` }
      )
  }
  for (const edit of edits.sort((a, b) => b.position - a.position))
    source =
      source.slice(0, edit.position) + edit.text + source.slice(edit.position)
  return source
}
