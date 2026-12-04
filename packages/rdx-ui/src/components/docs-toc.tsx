'use client'

import { useMessages } from '../providers/locale-provider'

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'

import { cn } from '@lexibase/rdx-ui/lib/utils'
import { EditPageLink } from './edit-page-link'
import { Separator } from './separator'

type Heading = { id: string; title: string; depth: number }
type HeadingNode = Heading & { children: HeadingNode[] }

// Each heading level indents its link and the progress line by one step.
const INDENT = 12
const LINE_WIDTH = 2
const CURVE = 6

/** The line's x position for a link nested `level` steps deep. */
const lineX = (level: number) => LINE_WIDTH / 2 + level * INDENT

/**
 * Draw one line down the list that runs beside each link at its own indent,
 * curving in beside nested headings and back out after them.
 */
function trackPath(links: HTMLElement[]) {
  let path = ''
  links.forEach((link, index) => {
    const x = lineX(Number(link.dataset.level))
    const top = link.offsetTop
    const bottom = top + link.offsetHeight
    const next = links[index + 1]
    const nextX = next ? lineX(Number(next.dataset.level)) : x
    if (!index) path += `M${x} ${top}`
    if (nextX === x) {
      path += ` L${x} ${bottom}`
      return
    }
    path +=
      ` L${x} ${bottom - CURVE}` +
      ` C${x} ${bottom} ${nextX} ${bottom} ${nextX} ${bottom + CURVE}`
  })
  return path
}

function headingTree(headings: Heading[]) {
  const roots: HeadingNode[] = []
  const parents: HeadingNode[] = []
  for (const heading of headings) {
    while (
      parents.length &&
      parents[parents.length - 1]!.depth >= heading.depth
    )
      parents.pop()
    const node: HeadingNode = { ...heading, children: [] }
    const siblings = parents[parents.length - 1]?.children ?? roots
    siblings.push(node)
    parents.push(node)
  }
  return roots
}

function HeadingLinks({
  nodes,
  baseDepth,
  activeId,
}: {
  nodes: HeadingNode[]
  baseDepth: number
  activeId: string
}) {
  return (
    <ol>
      {nodes.map((heading) => (
        <li key={heading.id}>
          <a
            href={`#${encodeURIComponent(heading.id)}`}
            aria-current={heading.id === activeId ? 'location' : undefined}
            data-level={heading.depth - baseDepth}
            style={{
              paddingLeft: INDENT + (heading.depth - baseDepth) * INDENT,
            }}
            className={cn(
              'block rounded-sm py-1 pr-2 text-sm leading-5 text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              heading.id === activeId && 'font-medium text-rdx-selected'
            )}
          >
            {heading.title}
          </a>
          {heading.children.length > 0 && (
            <HeadingLinks
              nodes={heading.children}
              baseDepth={baseDepth}
              activeId={activeId}
            />
          )}
        </li>
      ))}
    </ol>
  )
}

/** Read the rendered MDX, sharing exactly the IDs used by document links. */
export function DocsToc({
  contentId = 'rdx-main',
  editHref,
  lang,
}: {
  contentId?: string
  /** Shown under the list; the page footer hides its own copy meanwhile. */
  editHref?: string
  lang?: string
}) {
  const pathname = usePathname()
  return (
    <PageToc
      key={pathname}
      contentId={contentId}
      editHref={editHref}
      lang={lang}
    />
  )
}

function PageToc({
  contentId,
  editHref,
  lang,
}: {
  contentId: string
  editHref?: string
  lang?: string
}) {
  const messages = useMessages()
  const [headings, setHeadings] = useState<Heading[]>([])
  const [activeId, setActiveId] = useState('')
  // How far the reader is through the active section, from 0 to 1.
  const [sectionProgress, setSectionProgress] = useState(0)
  const navRef = useRef<HTMLElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const fillRef = useRef<SVGRectElement | null>(null)
  // React IDs may hold characters that url(#...) references cannot.
  const clipId = `rdx-toc-${useId().replace(/[^\w-]/g, '')}`
  const [track, setTrack] = useState({ path: '', width: 0, height: 0 })

  useEffect(() => {
    const content = document.getElementById(contentId)
    if (!content) return
    let elements: HTMLHeadingElement[] = []
    let frame = 0
    let scrollRoot: HTMLElement | null = content.parentElement
    while (
      scrollRoot &&
      !/(auto|scroll)/.test(getComputedStyle(scrollRoot).overflowY)
    ) {
      scrollRoot = scrollRoot.parentElement
    }
    const scrollTarget = scrollRoot ?? window
    // Keep native fragment links/history; smooth the actual document scroller.
    // Match the TOC's xl visibility and leave reduced-motion navigation instant.
    const scrollElement = scrollRoot ?? document.documentElement
    const alreadySmooth = scrollElement.classList.contains(
      'xl:motion-safe:scroll-smooth'
    )
    scrollElement.classList.add('xl:motion-safe:scroll-smooth')
    function updateActive() {
      frame = 0
      const top = (scrollRoot?.getBoundingClientRect().top ?? 0) + 96
      let index = 0
      for (let i = 0; i < elements.length; i++) {
        if (elements[i]!.getBoundingClientRect().top > top) break
        index = i
      }
      const remaining =
        scrollElement.scrollHeight -
        scrollElement.clientHeight -
        scrollElement.scrollTop
      // A short final section cannot reach the top: there is no content left
      // to scroll. Reaching the document's bottom must still activate it.
      const atBottom =
        elements.length > 0 &&
        scrollElement.scrollHeight > scrollElement.clientHeight + 2 &&
        remaining <= 2
      if (atBottom) index = elements.length - 1
      let progress = 1
      const heading = elements[index]
      if (heading && !atBottom) {
        const read = top - heading.getBoundingClientRect().top
        const next = elements[index + 1]
        // The last section ends where the document stops scrolling.
        const length = next
          ? next.getBoundingClientRect().top -
            heading.getBoundingClientRect().top
          : read + Math.max(remaining, 0)
        progress = length > 0 ? Math.min(Math.max(read / length, 0), 1) : 0
      }
      setActiveId(heading?.id ?? '')
      setSectionProgress(Math.round(progress * 100) / 100)
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(updateActive)
    }
    function collect() {
      elements = Array.from(
        content!.querySelectorAll<HTMLHeadingElement>(
          'h2[id], h3[id], h4[id], h5[id], h6[id]'
        )
      ).filter(
        (element) =>
          element.getClientRects().length > 0 &&
          !!element.id &&
          !!element.textContent?.trim() &&
          !element.closest('[data-slot="step-panel"][inert]') &&
          getComputedStyle(element).visibility !== 'hidden'
      )
      setHeadings(
        elements
          .map((element) => ({
            id: element.id,
            title:
              (
                element.querySelector('[data-rdx-heading-text]') ?? element
              ).textContent?.trim() ?? '',
            depth: Number(element.tagName.slice(1)),
          }))
          .filter((heading) => heading.title)
      )
      schedule()
    }
    const initialFrame = requestAnimationFrame(collect)
    const observer = new MutationObserver(collect)
    observer.observe(content, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['hidden', 'style', 'class', 'id', 'inert'],
    })
    scrollTarget.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', collect)
    const resize = new ResizeObserver(schedule)
    resize.observe(content)
    return () => {
      observer.disconnect()
      resize.disconnect()
      scrollTarget.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', collect)
      cancelAnimationFrame(frame)
      cancelAnimationFrame(initialFrame)
      if (!alreadySmooth)
        scrollElement.classList.remove('xl:motion-safe:scroll-smooth')
    }
  }, [contentId])

  // Measure the rendered links so the line follows their indents.
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list) return
    const links = Array.from(
      list.querySelectorAll<HTMLElement>('a[data-level]')
    )
    const deepest = Math.max(
      0,
      ...links.map((link) => Number(link.dataset.level))
    )
    setTrack({
      path: trackPath(links),
      width: lineX(deepest) + LINE_WIDTH,
      height: list.offsetHeight,
    })
  }, [headings])

  // The line fills down to the reading position: through the active link,
  // as far as the reader has gone in its section.
  useLayoutEffect(() => {
    const list = listRef.current
    const fill = fillRef.current
    const link = list?.querySelector<HTMLElement>('a[aria-current]')
    if (!list || !fill) return
    const filled = link
      ? link.offsetTop + sectionProgress * link.offsetHeight
      : 0
    fill.setAttribute('height', String(filled))
    fill.setAttribute('data-rdx-toc-progress', String(Math.round(filled)))
    // Long lists scroll on their own; keep the active link in view.
    const nav = navRef.current
    if (!nav || !link || nav.scrollHeight <= nav.clientHeight) return
    const linkTop = link.offsetTop
    const linkBottom = linkTop + link.offsetHeight
    if (linkTop < nav.scrollTop) nav.scrollTop = linkTop
    else if (linkBottom > nav.scrollTop + nav.clientHeight)
      nav.scrollTop = linkBottom - nav.clientHeight
  }, [activeId, sectionProgress, track])

  if (headings.length < 2) return null
  const baseDepth = Math.min(...headings.map((heading) => heading.depth))
  return (
    // A zero-height sticky anchor follows the docs scroller without taking
    // space from the page, whatever the navbar height.
    <div data-rdx-toc className="sticky top-0 z-30 hidden h-0 xl:block">
      <aside className="absolute left-[calc(50%+--theme(--container-page)/2+2.5rem)] top-8 flex max-h-[calc(100dvh-9rem)] w-56 flex-col gap-3">
        <p className="text-sm font-medium text-foreground">
          {messages.onThisPage}
        </p>
        <nav
          ref={navRef}
          aria-label={messages.onThisPage}
          className="min-h-0 overflow-y-auto scrollbar-none"
        >
          <div ref={listRef} className="relative">
            <svg
              aria-hidden="true"
              width={track.width}
              height={track.height}
              className="pointer-events-none absolute left-0 top-0 overflow-visible"
            >
              <defs>
                <clipPath id={clipId}>
                  <rect
                    ref={fillRef}
                    x={-4}
                    y={0}
                    width={track.width + 8}
                    height={0}
                  />
                </clipPath>
              </defs>
              <path
                d={track.path}
                fill="none"
                strokeWidth={LINE_WIDTH}
                strokeLinecap="round"
                className="stroke-border"
              />
              <path
                d={track.path}
                fill="none"
                strokeWidth={LINE_WIDTH}
                strokeLinecap="round"
                clipPath={`url(#${clipId})`}
                className="stroke-rdx-selected"
              />
            </svg>
            <HeadingLinks
              nodes={headingTree(headings)}
              baseDepth={baseDepth}
              activeId={activeId}
            />
          </div>
        </nav>
        {editHref && (
          <>
            <Separator className="shrink-0" />
            <EditPageLink
              href={editHref}
              lang={lang}
              className="shrink-0 md:mx-0 md:max-w-none"
            />
          </>
        )}
      </aside>
    </div>
  )
}
