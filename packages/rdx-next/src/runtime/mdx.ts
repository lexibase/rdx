import type { ComponentType } from 'react'
import { compileMDX } from 'next-mdx-remote/rsc'
import remarkGfm from 'remark-gfm'
import {
  findMdxIssues,
  rehypeStaticValues,
  remarkDocumentLinks,
  remarkDocumentationComponents,
  remarkStaticValues,
  rehypeDocumentationHeadings,
  rehypeDocumentationCode,
  type DocumentLinkOptions,
} from '@lexibase/rdx-core/mdx'

/** Exports of components/mdx.tsx that a page can use as `<Name />`. */
export function getProjectComponents(exports: Record<string, unknown> = {}) {
  return Object.fromEntries(
    Object.entries(exports).filter(
      ([name, value]) => /^\p{Lu}/u.test(name) && value != null
    )
  ) as Record<string, ComponentType>
}

type MessageFile = {
  fail: (message: string, place?: { start: object }) => never
}

/** Name the file to edit, instead of MDX's hint to import the component. */
function remarkKnownComponents(names: ReadonlySet<string>) {
  return (tree: unknown, file: unknown) => {
    const issue = findMdxIssues(tree, names).find(
      ({ kind }) => kind === 'component'
    )
    if (issue)
      (file as MessageFile).fail(`[RDX] ${issue.message}`, issue.position)
  }
}

export function compileDocumentation(
  source: string,
  components: Parameters<typeof compileMDX>[0]['components'],
  links?: DocumentLinkOptions,
  grammars?: Parameters<typeof rehypeDocumentationCode>[0],
  themes?: Parameters<typeof rehypeDocumentationCode>[1]
) {
  return compileMDX({
    source,
    components,
    options: {
      blockJS: true,
      blockDangerousJS: true,
      mdxOptions: {
        format: links?.sourcePath.endsWith('.md') ? 'md' : 'mdx',
        remarkPlugins: [
          remarkGfm,
          remarkDocumentationComponents,
          remarkStaticValues,
          [remarkKnownComponents, new Set(Object.keys(components ?? {}))],
          [remarkDocumentLinks, links],
        ],
        rehypePlugins: [
          rehypeStaticValues,
          rehypeDocumentationHeadings,
          [rehypeDocumentationCode, grammars, themes],
        ],
      },
    },
  })
}
