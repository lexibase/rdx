import { docsIndexer } from '@/lib/docs'
import { Sidebar } from '@/components/layout/Sidebar'

export default async function DocsLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ version: string }>
}) {
  const { version } = await params
  const resolvedParams = version || 'canary'
  const categories = await docsIndexer(resolvedParams)

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden relative">
      <Sidebar categories={categories} />
      <div
        data-rdx-docs-scroll
        className="rdx-scroll-fade relative flex-1 min-w-0 h-full overflow-y-auto outline-none"
      >
        {children}
      </div>
    </div>
  )
}
