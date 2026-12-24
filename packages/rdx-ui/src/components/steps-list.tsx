import type { ReactNode } from 'react'

/** Numbered steps, all visible, joined by a line. Written as `:::steps{list}`. */
export function StepsList({ children }: { children: ReactNode }) {
  return (
    // Safari drops the list semantics of an unstyled list without the role.
    <ol
      role="list"
      data-slot="steps-list"
      className="my-6 min-w-0 list-none [counter-reset:rdx-step]"
    >
      {children}
    </ol>
  )
}

/** The first child is the step's `###` heading, kept as a page section. */
export function StepsListItem({ children }: { children: ReactNode }) {
  return (
    <li
      data-slot="steps-list-item"
      className="relative pb-8 ps-11 [counter-increment:rdx-step] last:pb-0 not-last:after:absolute not-last:after:start-3.5 not-last:after:top-9 not-last:after:bottom-1 not-last:after:w-px not-last:after:-translate-x-1/2 not-last:after:bg-border rtl:not-last:after:translate-x-1/2"
    >
      <span
        aria-hidden="true"
        className="absolute start-0 top-0 flex size-7 items-center justify-center rounded-full border bg-muted text-sm font-medium tabular-nums before:content-[counter(rdx-step)]"
      />
      <div className="min-w-0 [&>:last-child]:mb-0 [&>h3+*]:mt-2 [&>h3]:my-0 [&>h3]:text-lg [&>h3]:leading-7">
        {children}
      </div>
    </li>
  )
}
