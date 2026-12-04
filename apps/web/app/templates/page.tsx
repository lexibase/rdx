import { readFile } from 'node:fs/promises'
import path from 'node:path'

import type { Metadata } from 'next'
import {
  Card,
  CardContent,
  CardDescription,
} from '@lexibase/rdx-ui/components/card'
import { CodeBlockCopyButton } from '@lexibase/rdx-ui/components/code-block'
import { HighlightDot } from '@lexibase/rdx-ui/components/highlight-dot'

import { TemplatePreviewDialog } from '@/components/templates/template-preview-dialog'
import VideoFirst from '@/components/templates/video-first'
import { VideoFirstThumbnail } from '@/components/templates/video-first-thumbnail'
import { basePath } from '@/rdx.config'

const description =
  'Explore landing page templates and make one your own in RDX.'

const templates = [
  {
    id: 'video-first',
    title: 'Video first',
    description: 'A video hero, illustrated features, and a guided setup.',
    isNew: true,
    Demo: VideoFirst,
    Thumbnail: VideoFirstThumbnail,
  },
]

export const metadata: Metadata = {
  title: 'Templates',
  description,
}

export default async function TemplatesPage() {
  const entries = await Promise.all(
    templates.map(async (template) => ({
      ...template,
      source: await readFile(
        path.join(process.cwd(), 'components/templates', `${template.id}.tsx`),
        'utf8'
      ),
    }))
  )

  return (
    <main
      id="rdx-main"
      tabIndex={-1}
      className="rdx-scroll-fade relative min-h-0 flex-1 overflow-y-auto outline-none"
    >
      <div className="mx-auto w-full max-w-6xl px-6 py-14 md:px-10 md:py-20">
        <header className="mx-auto max-w-2xl text-center">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Landing page templates
          </h1>
          <p className="mt-3 text-base leading-7 text-muted-foreground">
            Pick a layout, try the demo, and make it yours.
          </p>
        </header>
        <ul
          aria-label="Landing page templates"
          className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          {entries.map(
            ({ id, title, description, isNew, Demo, Thumbnail, source }) => (
              <li key={id}>
                <Card className="relative h-full gap-0 overflow-visible bg-muted/50 py-0 focus-within:ring-foreground/25 hover:shadow-lg hover:ring-foreground/25 motion-safe:transition-[translate,box-shadow] motion-safe:duration-200 motion-safe:ease-out motion-safe:hover:-translate-y-1">
                  <div className="relative overflow-hidden rounded-t-xl">
                    <Thumbnail basePath={basePath} />
                    <div className="absolute inset-x-2 bottom-3 flex justify-center motion-safe:transition-opacity motion-safe:duration-200 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 group-hover/card:opacity-100 focus-within:opacity-100">
                      <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-border bg-background p-1.5 shadow-sm">
                        <TemplatePreviewDialog title={title} source={source}>
                          <Demo basePath={basePath} />
                        </TemplatePreviewDialog>
                        <CodeBlockCopyButton
                          size="sm"
                          variant="outline"
                          value={source}
                        >
                          Copy code
                        </CodeBlockCopyButton>
                      </div>
                    </div>
                  </div>
                  {isNew && (
                    <HighlightDot
                      kind="new"
                      className="pointer-events-none absolute -top-1.5 -end-1 z-10 size-3"
                    />
                  )}
                  <CardContent className="flex-1 py-4">
                    <header className="space-y-1">
                      <h2 className="text-base leading-snug font-semibold tracking-tight">
                        {title}
                        {isNew && <span className="sr-only"> (new)</span>}
                      </h2>
                      <CardDescription>{description}</CardDescription>
                    </header>
                  </CardContent>
                </Card>
              </li>
            )
          )}
        </ul>
        <p className="mt-6 text-sm leading-6 text-muted-foreground">
          Paste the code into <code>components/home.tsx</code> and set{' '}
          <code>{'homepage: { enabled: true, translations: true }'}</code> in{' '}
          <code>rdx.config.ts</code>.
        </p>
      </div>
    </main>
  )
}
