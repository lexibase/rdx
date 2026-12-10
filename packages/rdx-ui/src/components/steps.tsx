'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import {
  Children,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

import { cn } from '../lib/utils'
import { formatMessage } from '../lib/i18n'
import { useMessages } from '../providers/locale-provider'
import { Button } from './button'
import { Card, CardContent, CardHeader, CardTitle } from './card'

// Layout effects only run in the browser; the server render keeps every panel.
const useBrowserLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect

function StepPanel({
  children,
  active,
  panelRef,
}: {
  children: ReactNode
  active: boolean
  panelRef: (element: HTMLDivElement | null) => void
}) {
  const panel = useRef<HTMLDivElement>(null)
  const wasActive = useRef(active)

  useEffect(() => {
    if (active && !wasActive.current)
      panel.current?.focus({ preventScroll: true })
    wasActive.current = active
  }, [active])

  return (
    <div
      ref={(element) => {
        panel.current = element
        panelRef(element)
      }}
      data-slot="step-panel"
      tabIndex={-1}
      inert={!active}
      aria-hidden={!active || undefined}
      className="min-w-0 shrink-0 basis-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      {children}
    </div>
  )
}

export function Steps({ children }: { children: ReactNode }) {
  const messages = useMessages()
  const reduceMotion = useReducedMotion()
  const steps = Children.toArray(children)
  const [page, setPage] = useState(0)
  const index = Math.min(page, steps.length - 1)
  const card = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLDivElement>(null)
  const panels = useRef<(HTMLDivElement | null)[]>([])
  // The viewport takes the active panel's height, so a short step does not
  // keep the space of the tallest one. Undefined until measured.
  const [height, setHeight] = useState<number>()
  // The first measurement snaps into place; only navigation animates.
  const [navigated, setNavigated] = useState(false)
  const returnToTop = useRef(false)

  useBrowserLayoutEffect(() => {
    const panel = panels.current[index]
    if (!panel) return
    const update = () => setHeight(panel.offsetHeight)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(panel)
    return () => observer.disconnect()
  }, [index])

  // Runs after the new panel takes focus. The jump is instant: the panel's
  // sideways transition already shows the change, and the height transition
  // interrupts a smooth scroll halfway.
  useEffect(() => {
    if (!returnToTop.current) return
    returnToTop.current = false
    card.current?.scrollIntoView({ behavior: 'instant', block: 'start' })
  }, [index])

  if (index < 0) return null

  function navigate(direction: number) {
    setNavigated(true)
    setPage((current) =>
      Math.max(
        0,
        Math.min(
          Math.min(current, steps.length - 1) + direction,
          steps.length - 1
        )
      )
    )
    // The header sticks while a long step scrolls by; when the card's top has
    // passed it, the next step would open mid-page, so bring the top back.
    const top = card.current?.getBoundingClientRect().top
    const stuck = header.current?.getBoundingClientRect().top
    returnToTop.current =
      top !== undefined && stuck !== undefined && top < stuck
  }

  // Arrow keys move between steps from anywhere in the card, except where the
  // focused element uses them itself: text fields, tabs, and scrollable code
  // blocks and tables. A nested component that handles the key first wins.
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return
    const direction =
      event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!direction) return
    if (
      event.target instanceof Element &&
      event.target.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="tablist"], [role="slider"], pre, [data-slot="mdx-table-scroll"]'
      )
    )
      return
    const target = index + direction
    if (target < 0 || target >= steps.length) return
    event.preventDefault()
    navigate(direction)
  }

  const duration = reduceMotion ? 0 : 0.24

  return (
    <Card
      ref={card}
      // Clip instead of hiding overflow: a hidden overflow would become the
      // header's scroll container and stop it from sticking.
      className="my-6 w-full min-w-0 scroll-mt-6 overflow-clip text-base"
      data-slot="steps"
      onKeyDown={handleKeyDown}
    >
      {/* The header follows a long step, below the docs scroller's top fade.
          Its shadow fills that fade with the card; the card clips it otherwise. */}
      <CardHeader
        ref={header}
        className="sticky top-6 z-10 -mt-(--card-spacing) -mb-3 rounded-none bg-card pt-(--card-spacing) pb-3 shadow-[0_-1.5rem_0_var(--color-card)]"
      >
        <div className="flex items-center gap-3">
          <div aria-hidden="true" className="flex min-w-0 flex-1 gap-1.5">
            {steps.map((_, position) => (
              <span
                key={position}
                className={cn(
                  'h-1.5 min-w-0 rounded-full motion-safe:transition-[flex-basis,background-color] motion-safe:duration-200',
                  position === index
                    ? 'basis-10 bg-rdx-selected'
                    : 'basis-2.5 bg-muted-foreground/25'
                )}
              />
            ))}
          </div>
          {steps.length > 1 && (
            <div className="flex shrink-0 gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={messages.previous}
                title={messages.previous}
                disabled={index === 0}
                onClick={() => navigate(-1)}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label={messages.next}
                title={messages.next}
                disabled={index === steps.length - 1}
                onClick={() => navigate(1)}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>
        <p
          role="status"
          className="m-0 text-sm font-medium text-muted-foreground"
        >
          {formatMessage(messages.stepProgress, {
            current: String(index + 1),
            total: String(steps.length),
          })}
        </p>
      </CardHeader>
      <CardContent className="min-w-0">
        <div
          className={cn(
            'overflow-clip',
            navigated &&
              'motion-safe:transition-[height] motion-safe:duration-240 motion-safe:ease-in-out'
          )}
          style={{ height }}
        >
          <motion.div
            className="flex items-start"
            initial={false}
            animate={{ x: `${-index * 100}%` }}
            transition={{ duration, ease: 'easeInOut' }}
          >
            {steps.map((step, position) => (
              <StepPanel
                key={position}
                active={position === index}
                panelRef={(element) => {
                  panels.current[position] = element
                }}
              >
                {step}
              </StepPanel>
            ))}
          </motion.div>
        </div>
      </CardContent>
    </Card>
  )
}

export function Step({ children }: { children: ReactNode }) {
  return <div className="min-w-0 [&>:last-child]:mb-0">{children}</div>
}

export function StepTitle({ children }: { children: ReactNode }) {
  return <CardTitle className="text-lg font-semibold">{children}</CardTitle>
}
