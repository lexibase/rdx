import { DocsLayout } from '@lexibase/rdx-next/runtime'

import { getProject } from '../../../rdx-project'

export default async function DocumentationLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <DocsLayout project={await getProject()}>{children}</DocsLayout>
}
