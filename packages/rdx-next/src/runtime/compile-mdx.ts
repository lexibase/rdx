import type { ReactElement } from 'react'
import { createElement } from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import { evaluate, type EvaluateOptions } from '@mdx-js/mdx'
import { remarkBlockJavaScript } from '@lexibase/rdx-core/mdx'

type Content = Awaited<ReturnType<typeof evaluate>>['default']
export type MdxComponents = NonNullable<Parameters<Content>[0]['components']>

/** The lines around a compiler error, with a mark on the one it names. */
function excerpt(source: string, line: number) {
  const first = Math.max(0, line - 3)
  return source
    .split(/\r?\n/)
    .slice(first, line + 2)
    .map((text, index) => `${first + index + 1 === line ? '>' : ' '} ${text}`)
    .join('\n')
}

/**
 * Compile and render a page on the server. MDX turns pages into JavaScript, so
 * the last remark plugin always removes the code written in them: no caller can
 * turn it off.
 */
export async function compileMdx({
  source,
  sourcePath,
  components = {},
  format = 'mdx',
  remarkPlugins,
  rehypePlugins,
}: {
  source: string
  /** Named in errors. */
  sourcePath?: string
  components?: MdxComponents
  format?: 'md' | 'mdx'
  remarkPlugins?: EvaluateOptions['remarkPlugins']
  rehypePlugins?: EvaluateOptions['rehypePlugins']
}): Promise<{ content: ReactElement }> {
  let Page: Content
  try {
    Page = (
      await evaluate(source, {
        ...jsxRuntime,
        format,
        remarkPlugins: [...(remarkPlugins ?? []), remarkBlockJavaScript],
        rehypePlugins,
      })
    ).default
  } catch (cause) {
    const failure = cause as Error & { line?: number }
    const message = failure.message.replace(/^\[RDX\] /, '')
    // An unclosed tag has its position only in the text: (3:1-3:6).
    const line =
      failure.line ?? Number(message.match(/\((\d+):\d+-\d+:\d+\)/)?.[1] ?? 0)
    const error = new Error(
      `[RDX] Could not compile ${sourcePath ?? 'the document'}: ${message}${line ? `\n\n${excerpt(source, line)}\n` : ''}`
    )
    // The stack only shows compiler internals. The message has what to fix.
    error.stack = ''
    throw error
  }
  return { content: createElement(Page, { components }) }
}
