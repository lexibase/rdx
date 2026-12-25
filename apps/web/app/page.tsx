import { redirect } from 'next/navigation'

import Home from '@/components/home'
import config from '@/rdx.config'

export default function HomePage() {
  if (!config.homepage) redirect('/docs')
  return (
    <main
      id="rdx-main"
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col outline-none"
    >
      <Home />
    </main>
  )
}
