import { Analytics } from '@vercel/analytics/next'

import { withBasePath } from '@lexibase/rdx-core'
import type { RDXConfig } from '@lexibase/rdx-types'

/** Statistics of the published site; development visits are not counted. */
export function SiteAnalytics({ config }: { config: RDXConfig }) {
  const { analytics } = config
  if (!analytics || process.env.NODE_ENV !== 'production') return null
  if (analytics === 'vercel') return <Analytics />
  // React spells these two HTML attributes in camelCase.
  const { crossorigin, referrerpolicy, ...attributes } =
    analytics.attributes ?? {}
  return (
    <script
      defer
      {...attributes}
      crossOrigin={crossorigin as 'anonymous' | undefined}
      referrerPolicy={referrerpolicy as 'origin' | undefined}
      src={withBasePath(analytics.script, config.site.basePath)}
    />
  )
}
