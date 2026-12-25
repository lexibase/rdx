import type { Metadata } from 'next'
import {
  DocsPage,
  getDocsRouteParams,
  getDocumentMetadata,
} from '@lexibase/rdx-next/runtime'

import { components } from '../../../../rdx-mdx'
import { getProject } from '../../../../rdx-project'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug?: string[] }>
}): Promise<Metadata> {
  const { slug } = await params
  return getDocumentMetadata({ project: await getProject(), slug })
}

export async function generateStaticParams() {
  return getDocsRouteParams(await getProject())
}

export default async function DocumentationPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>
}) {
  const { slug } = await params

  return (
    <DocsPage
      slug={slug}
      project={await getProject()}
      components={components}
    />
  )
}
