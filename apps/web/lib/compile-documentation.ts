import remarkGfm from 'remark-gfm'
import { withBasePath } from '@lexibase/rdx-core'
import {
  rehypeStaticValues,
  remarkDocumentLinks,
  remarkDocumentationComponents,
  remarkStaticValues,
  rehypeDocumentationHeadings,
  rehypeDocumentationCode,
} from '@lexibase/rdx-core/mdx'
import { compileMdx, type MdxComponents } from '@lexibase/rdx-next/runtime'

import { basePath } from '@/rdx.config'

import { getDocumentation } from './docs'

export async function compileDocument(
  version: string,
  slug: string,
  components: MdxComponents,
  docs?: Awaited<ReturnType<typeof getDocumentation>>
) {
  docs ??= await getDocumentation()
  const document = docs.document(version, slug)
  const source = docs.source(version)
  if (!document || !source) return null
  return compileMdx({
    source: document.content,
    sourcePath: document.sourcePath,
    components,
    format: document.sourcePath.endsWith('.md') ? 'md' : 'mdx',
    remarkPlugins: [
      remarkGfm,
      remarkDocumentationComponents,
      remarkStaticValues,
      [
        remarkDocumentLinks,
        {
          sourceRoot: source.docsDir,
          sourcePath: document.sourcePath,
          routePrefix: version,
          documents: docs.pages(version),
          ...(basePath
            ? { publicHref: (href: string) => withBasePath(href, basePath) }
            : {}),
        },
      ],
    ],
    rehypePlugins: [
      rehypeStaticValues,
      rehypeDocumentationHeadings,
      [rehypeDocumentationCode, docs.syntaxGrammars, docs.syntaxThemes],
    ],
  })
}
