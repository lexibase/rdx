import { defineConfig } from '@lexibase/rdx'

export default defineConfig({
  site: {
    // The single site name: browser titles, social previews and default branding.
    name: 'My documentation',
    description: 'Documentation built with RDX.',
    // Primary language. English interface text is built in; other languages
    // translate it, and category names, in _labels.json (run: rdx i18n sync).
    lang: 'en',
    // Footer starting year. Change it to an earlier founding year if needed.
    since: new Date().getFullYear(),
    // Set the public address for the sitemap and share images.
    // url: 'https://docs.example.com',
  },
  navbar: {
    // logo: '/images/logo.png', // File in public/images/; PNG, SVG and other image formats work.
    // Or import your components/logo.tsx and set logo: Logo.
    // github: 'https://github.com/you/project', // Shows the GitHub button.
    themeToggle: true,
  },
  // Create components/home.tsx, then uncomment this to show it at '/'.
  // homepage: true,
  // Icons and link previews; '/' paths refer to files you add to public/.
  // seo: {
  //   icons: { icon: '/icon.svg', shortcut: '/favicon.ico' },
  // },
})
