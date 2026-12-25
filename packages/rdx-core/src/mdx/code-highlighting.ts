import rehypeShiki from '@shikijs/rehype'
import rehypeShikiFromHighlighter from '@shikijs/rehype/core'
import {
  createHighlighter,
  type BundledTheme,
  type LanguageRegistration,
} from 'shiki'

import type { RDXConfig, RdxProject } from '@lexibase/rdx-types'

import { formatFolderTree } from './folder-tree'

type CodeNode = {
  type: string
  tagName?: string
  properties?: Record<string, unknown>
  children?: CodeNode[]
  value?: string
  data?: unknown
}

/** Read literal fence attributes; quoted values may contain spaces or escapes. */
function codeOptions(meta: unknown): Record<string, string> {
  const properties: Record<string, string> = {}
  if (typeof meta !== 'string') return properties
  const attributes =
    /(?:^|\s)([\w-]+)(?:=(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s"']+)))?(?=\s|$)/g
  for (const match of meta.matchAll(attributes)) {
    const value = (match[2] ?? match[3] ?? match[4])
      ?.replace(/\\(["'\\])/g, '$1')
      .trim()
    if (match[1] === 'title' && value) properties['data-rdx-code-title'] = value
    if (match[1] === 'lineNumbers') {
      if (value !== undefined)
        throw new Error(
          'Invalid code fence metadata: lineNumbers must be a flag without a value.'
        )
      properties['data-rdx-code-line-numbers'] = 'true'
    }
    if (match[1] === 'startLine') {
      if (
        !value ||
        !/^\d+$/.test(value) ||
        !Number.isSafeInteger(Number(value)) ||
        Number(value) < 1
      )
        throw new Error(
          'Invalid code fence metadata: startLine must be a positive safe integer.'
        )
      properties['data-rdx-code-start-line'] = String(Number(value))
    }
  }
  return properties
}

function prepareCodeBlocks(node: CodeNode) {
  const code = node.tagName === 'pre' ? node.children?.[0] : undefined
  const data = code?.data
  const meta =
    data && typeof data === 'object' && 'meta' in data ? data.meta : undefined
  if (code)
    node.properties = {
      ...node.properties,
      ...codeOptions(meta ?? code.properties?.metastring),
    }
  const classes = code?.properties?.className
  if (
    code &&
    Array.isArray(classes) &&
    classes.some((name) => /^language-mermaid$/i.test(String(name)))
  ) {
    node.properties = { ...node.properties, 'data-rdx-code-mode': 'mermaid' }
    // Keep the definition literal; the browser loads Mermaid when needed.
    code.properties!.className = classes.filter(
      (name) => !/^language-mermaid$/i.test(String(name))
    )
    return
  }
  if (
    code &&
    Array.isArray(classes) &&
    classes.some((name) => /^language-folder$/i.test(String(name)))
  ) {
    node.properties = { ...node.properties, 'data-rdx-code-mode': 'folder' }
    code.properties!.className = classes.filter(
      (name) => !/^language-folder$/i.test(String(name))
    )
    code.children = [
      {
        type: 'text',
        value: formatFolderTree(
          code.children?.map((child) => child.value ?? '').join('') ?? ''
        ),
      },
    ]
    return
  }
  node.children?.forEach(prepareCodeBlocks)
}

type SyntaxGrammars = NonNullable<RdxProject['syntaxGrammars']>

// Keep custom grammars out of Shiki's shared singleton. Reuse the current
// configuration across pages and recreate it when its grammars or themes change.
let customHighlighter:
  { key: string; value: ReturnType<typeof createHighlighter> } | undefined

/** Apply syntax highlighting to Markdown code blocks on the server. */
export function rehypeDocumentationCode(
  this: ThisParameterType<typeof rehypeShiki>,
  grammars?: SyntaxGrammars,
  configuredThemes?: NonNullable<
    NonNullable<RDXConfig['docs']>['code']
  >['themes']
): ReturnType<typeof rehypeShiki> {
  const themes = {
    light: configuredThemes?.light ?? 'github-light',
    dark: configuredThemes?.dark ?? 'github-dark',
  }
  const diffVariants = new WeakMap<object, string[]>()
  const options: NonNullable<Parameters<typeof rehypeShiki>[0]> = {
    themes,
    defaultColor: false,
    addLanguageClass: true,
    // Load grammars only when a document uses them, not the whole bundle.
    langs: [],
    lazy: true,
    fallbackLanguage: 'text',
    // The copy button must retain MDX's original trailing newline.
    stripEndNewline: false,
    inline: false,
    transformers: [
      {
        name: 'rdx:diff-lines',
        pre(node) {
          Object.assign(node.properties, codeOptions(this.options.meta?.__raw))
          if (this.options.lang === 'diff')
            node.properties['data-rdx-code-mode'] = 'diff'
        },
        preprocess(code) {
          if (this.options.lang === 'diff') {
            let inHunk = false
            diffVariants.set(
              this.meta,
              code.split('\n').map((text) => {
                if (text.startsWith('diff --git ')) inHunk = false
                if (text.startsWith('@@')) {
                  inHunk = true
                  return 'hunk'
                }
                if (!inHunk && /^(\+\+\+|---)(?:\s|$)/.test(text))
                  return 'default'
                return text.startsWith('+')
                  ? 'added'
                  : text.startsWith('-')
                    ? 'removed'
                    : 'default'
              })
            )
          }
        },
        line(node, line) {
          if (this.options.lang !== 'diff') return
          node.properties['data-rdx-line-variant'] =
            diffVariants.get(this.meta)?.[line - 1] ?? 'default'
        },
      },
    ],
  }
  const highlight: ReturnType<typeof rehypeShiki> = grammars?.length
    ? async (tree, ...args) => {
        const key = JSON.stringify([grammars, themes])
        if (customHighlighter?.key !== key)
          customHighlighter = {
            key,
            value: createHighlighter({
              themes: Object.values(themes) as BundledTheme[],
              langs: grammars as LanguageRegistration[],
            }),
          }
        const highlighter = await customHighlighter.value
        const transform = rehypeShikiFromHighlighter(highlighter, options)
        const result = await transform(tree, ...args)
        if (result instanceof Error) throw result
        return result
      }
    : rehypeShiki.call(this, options)
  if (typeof highlight !== 'function') return highlight
  // Three named parameters make unified expect a callback instead of a Promise.
  return (tree, ...args) => {
    prepareCodeBlocks(tree)
    return highlight(tree, ...args)
  }
}
