import { Pencil } from 'lucide-react'

import { getMessages } from '../lib/i18n'
import { cn } from '../lib/utils'
import { Button } from './button'

export function EditPageLink({
  href,
  lang,
  className,
}: {
  href: string
  lang?: string
  className?: string
}) {
  const messages = getMessages(lang)
  return (
    <div
      data-rdx-edit-page
      className={cn('w-full md:mx-auto md:max-w-(--rdx-page-width)', className)}
    >
      <Button
        variant="link"
        size="link"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        <Pencil
          aria-hidden="true"
          className="me-1.5 inline size-3.5 align-baseline"
        />
        {messages.editThisPage}
        <span className="sr-only"> ({messages.opensInNewTab})</span>
      </Button>
    </div>
  )
}
