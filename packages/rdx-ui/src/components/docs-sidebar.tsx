'use client'

import { useMessages } from '../providers/locale-provider'

import { useLayoutEffect, useMemo, useRef } from 'react'
import type { RdxPageHighlight } from '@lexibase/rdx-types'

import { useRegisterMobileNavigation } from '../lib/mobile-navigation'

import { Button } from './button'
import { HighlightDot } from './highlight-dot'

export type SidebarCategory = {
  title: string
  links: { href: string; label: string; highlighting?: RdxPageHighlight }[]
}

/** The documentation tree shared by the wide sidebar and the mobile menu. */
export function DocsSidebarNavigation({
  categories,
  pathname,
  onNavigate,
}: {
  categories: SidebarCategory[]
  pathname: string
  onNavigate?: () => void
}) {
  const messages = useMessages()
  const pageOrder = new Map(
    categories
      .flatMap((category) => category.links)
      .map((page, index) => [page.href, index])
  )
  const currentIndex = pageOrder.get(pathname) ?? -1
  return (
    <nav aria-label={messages.documentationPages}>
      {categories.map((category, index) => (
        <div
          key={`${index}:${category.title}`}
          className="flex min-w-0 flex-col gap-0.5 mb-6 first:mt-4"
        >
          <p className="text-xs text-ring font-semibold uppercase mb-1 [overflow-wrap:anywhere]">
            {category.title}
          </p>
          {category.links.map((link) => (
            <Button
              key={link.href}
              variant="ghost"
              size="sm"
              active={pathname === link.href}
              aria-label={
                link.highlighting
                  ? `${link.label} (${link.highlighting === 'important' ? messages.sidebarImportant : messages.sidebarNew})`
                  : link.label
              }
              href={link.href}
              transitionTypes={
                currentIndex < 0 || link.href === pathname
                  ? undefined
                  : [
                      pageOrder.get(link.href)! < currentIndex
                        ? 'rdx-doc-back'
                        : 'rdx-doc-forward',
                    ]
              }
              onClick={onNavigate}
              aria-current={pathname === link.href ? 'page' : undefined}
              className={`h-auto min-h-8 w-full min-w-0 justify-start whitespace-normal py-1.5 text-left text-sm [overflow-wrap:anywhere] ${pathname === link.href ? 'text-accent-foreground' : 'text-primary'}`}
            >
              {link.label}
              {link.highlighting && (
                <HighlightDot
                  kind={link.highlighting}
                  data-rdx-sidebar-highlight={link.highlighting}
                  className="ms-auto"
                />
              )}
            </Button>
          ))}
        </div>
      ))}
    </nav>
  )
}

/** Height of the fade that `rdx-scroll-fade` draws on each edge, in pixels. */
const edgeFade = 24

/**
 * Generated routes render the sidebar inside the page, so every navigation
 * mounts a new one. The position outlives it, for as long as the same tree is
 * shown: another edition or language starts from its own current page.
 */
let lastScroll: { tree: string | undefined; top: number } | undefined

/**
 * Wide screens show the tree beside the page. Narrow screens open the same tree
 * from the navbar menu, which reads it from the mobile navigation registry.
 */
export function DocsSidebar({
  categories,
  pathname,
}: {
  categories: SidebarCategory[]
  pathname: string
}) {
  const docs = useMemo(() => ({ categories, pathname }), [categories, pathname])
  useRegisterMobileNavigation('docs', docs)
  const asideRef = useRef<HTMLElement | null>(null)
  const tree = categories[0]?.links[0]?.href
  // Runs before the effect below, which then sees the restored position.
  useLayoutEffect(() => {
    const aside = asideRef.current
    if (!aside) return
    if (lastScroll && lastScroll.tree === tree) aside.scrollTop = lastScroll.top
    return () => {
      lastScroll = { tree, top: aside.scrollTop }
    }
  }, [tree])
  // A page opened directly, from search or from a link may sit far down the
  // tree: bring its link into view, centered, without animating. A link cut by
  // the edge moves just enough to clear the fade, and a visible one, such as
  // one just clicked, leaves the scroll alone.
  useLayoutEffect(() => {
    const aside = asideRef.current
    const link = aside?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!aside || !link) return
    const box = aside.getBoundingClientRect()
    const rect = link.getBoundingClientRect()
    const above = box.top - rect.top
    const below = rect.bottom - box.bottom
    if (above <= 0 && below <= 0) return
    if (above >= rect.height || below >= rect.height)
      aside.scrollTop -= above + (aside.clientHeight - rect.height) / 2
    else if (above > 0) aside.scrollTop -= above + edgeFade
    else aside.scrollTop += below + edgeFade
  }, [pathname])
  return (
    // On wide screens the page spans the window and the tree sits against the
    // left edge of the centered text, mirroring the table of contents. Only
    // the tree itself scrolls; the empty space around it scrolls the page.
    <aside
      ref={asideRef}
      data-rdx-sidebar
      className="rdx-scroll-fade hidden md:block h-full w-40 lg:w-56 shrink-0 overflow-y-auto scrollbar-none p-4 xl:absolute xl:inset-y-0 xl:right-[calc(50%+--theme(--container-page)/2+1rem)] xl:z-10 xl:w-64"
    >
      <DocsSidebarNavigation categories={categories} pathname={pathname} />
    </aside>
  )
}
