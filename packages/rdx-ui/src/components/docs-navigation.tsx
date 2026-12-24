'use client'

import { usePathname } from 'next/navigation'
import { useMemo, type ComponentProps } from 'react'

import { DocsSidebar, type SidebarCategory } from './docs-sidebar'
import { LanguageDropdown } from './language-dropdown'
import { VersionDropdown, type VersionOption } from './version-dropdown'

/*
 * The documentation layout outlives page changes, so what depends on the
 * current page is read from the URL here instead of from the server.
 */

/** Where one edition's pages live, and the page its bare address opens. */
export type DocsLocation = { root: string; first?: string }

function readablePath(path: string) {
  const trimmed = path.replace(/\/$/, '')
  try {
    return decodeURIComponent(trimmed)
  } catch {
    return trimmed
  }
}

/** Route of the open page inside its edition, without encoding. */
function useDocsSlug({ root, first }: DocsLocation) {
  const pathname = readablePath(usePathname() ?? '')
  const prefix = `${readablePath(root)}/`
  return pathname.startsWith(prefix) ? pathname.slice(prefix.length) : first
}

function pageHref(root: string, slug: string | undefined) {
  return [root, ...(slug ? slug.split('/').map(encodeURIComponent) : [])].join(
    '/'
  )
}

export function DocsNavigation({
  categories,
  location,
}: {
  categories: SidebarCategory[]
  location: DocsLocation
}) {
  return (
    <DocsSidebar
      categories={categories}
      pathname={pageHref(location.root, useDocsSlug(location))}
    />
  )
}

/** `missing` lists pages of the open edition that this one does not have. */
export type DocsVersionOption = VersionOption & {
  root: string
  missing: string[]
}

/** Keep readers on the same page when the other edition has it. */
export function DocsVersionDropdown({
  options,
  currentId,
  location,
}: {
  options: DocsVersionOption[]
  currentId: string
  location: DocsLocation
}) {
  const slug = useDocsSlug(location)
  const links = useMemo(
    () =>
      options.map(({ root, missing, ...option }) => ({
        ...option,
        href:
          slug && !missing.includes(slug) ? pageHref(root, slug) : option.href,
      })),
    [options, slug]
  )
  return <VersionDropdown options={links} currentId={currentId} />
}

/** Every language has every page; an untranslated one shows the original. */
export function DocsLanguageDropdown({
  options,
  location,
  ...props
}: ComponentProps<typeof LanguageDropdown> & { location: DocsLocation }) {
  const slug = useDocsSlug(location)
  const links = useMemo(
    () =>
      options.map((option) => ({
        ...option,
        href: pageHref(option.href, slug),
      })),
    [options, slug]
  )
  return <LanguageDropdown {...props} options={links} />
}
