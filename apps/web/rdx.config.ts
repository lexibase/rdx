import { defineConfig } from '@lexibase/rdx-core/config'
import { changelog } from '@lexibase/rdx-changelog'
import type { RDXConfig } from '@lexibase/rdx-types'
import { versioning } from '@lexibase/rdx-versioning'
import { Logo } from '@lexibase/rdx-ui/components/logo'

const config = {
  site: {
    // The single site name: browser titles, social previews and default branding.
    name: 'RDX',
    // Public address for the sitemap, canonical links and share images.
    url: process.env.NEXT_PUBLIC_SITE_URL || 'https://rdx-tool.vercel.app',
    description:
      'Simple documentation built on Next.js, Tailwind CSS, and shadcn/ui. Write MDX, add folders, and publish your docs.',
    lang: 'en',
    // Starting year used in the footer; equal start/current years appear once.
    since: 2025,
  },
  navbar: {
    // Image from public/ (e.g. '/images/logo.png') or a React component accepting className.
    logo: Logo,
    github: 'https://github.com/lexibase/rdx',
  },
  // Shows components/home.tsx at '/'.
  homepage: true,
  // Search and the table of contents are on by default.
  docs: {
    // Edit URL up to this project root in the repository.
    editLink: 'https://github.com/lexibase/rdx/edit/main/apps/web',
    code: {
      languages: { 'task-example': './grammars/task-example.tmLanguage.json' },
    },
  },
  // '/' paths refer to files in public/.
  seo: {
    authors: [{ name: 'DuHNunes', url: 'https://github.com/lexibase/rdx' }],
    keywords: [
      'duhnunes',
      'RDX',
      'documentation',
      'nextjs',
      'tailwindcss',
      'shadcn',
      'mdx',
    ],
    icons: {
      // Browser tab icons; each entry can specify its size and MIME type.
      icon: [
        { url: '/icons/favicon-96x96.png', sizes: '96x96', type: 'image/png' },
        { url: '/icons/favicon.svg', type: 'image/svg+xml' },
      ],
      shortcut: '/favicon.ico', // Traditional favicon link for browser compatibility.
    },
    // Web app manifest (name, icons, etc.). This file must exist in public/.
    manifest: '/site.webmanifest',
    // Shared preview images; documentation pages use their own title and description.
    openGraph: {
      type: 'website',
      images: [
        {
          url: '/icons/favicon-96x96.png',
          width: 96,
          height: 96,
          alt: 'RDX logo',
        },
      ],
    },
    twitter: {
      card: 'summary',
      images: ['/icons/favicon-96x96.png'],
    },
  },
  // Installed plugins only become active when registered here.
  plugins: [versioning(), changelog()],
} satisfies RDXConfig

export const { basePath }: RDXConfig['site'] = config.site
export default defineConfig(config)
