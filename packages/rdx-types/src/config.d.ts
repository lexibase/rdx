import type { ComponentType } from 'react'
import type { RdxPlugin } from './plugins'

/**
 * Public configuration shared by defineConfig, the CLI, runtime and plugins.
 *
 * Only site.name is required. Live documentation always lives in docs/; the
 * generated .rdx/ directory is not a customization API.
 *
 * @example
 * export default defineConfig({
 *   site: { name: 'My documentation', url: 'https://docs.example.com' },
 *   navbar: { github: 'https://github.com/example/project' },
 * })
 */
export type RDXConfig = {
  /** Identity and address of the site. */
  site: RdxSite
  /** Logo, optional label and actions in the shared navbar. */
  navbar?: RdxNavbar
  /**
   * Show components/home.tsx at '/'. When false or omitted, '/' redirects to '/docs'.
   * @defaultValue false
   */
  homepage?: boolean
  /** Reading features of the documentation pages. */
  docs?: RdxDocs
  /**
   * Theme used on first visit, before the reader chooses a preference.
   * 'system' follows the operating system's color preference.
   * @defaultValue 'system'
   */
  theme?: 'system' | 'dark' | 'light'
  /** Icons, link previews and other search and sharing metadata. */
  seo?: RdxSeo
  /**
   * Visitor statistics: 'vercel' for Vercel Web Analytics, or the script tag of
   * another service. Loads only on the published site, never in `rdx dev`.
   */
  analytics?: RdxAnalytics
  /**
   * Activated plugin objects, returned by their factories, e.g. versioning().
   * Installing a package alone does not activate it. Hooks run in this order.
   * @defaultValue []
   */
  plugins?: RdxPlugin[]
}

/** Identity and address of the site. */
export type RdxSite = {
  /**
   * Required, non-empty site name: the single source of shared branding.
   * Supplies the browser title and page-title suffix, social-preview defaults,
   * footer and accessible logo name.
   */
  name: string
  /**
   * Public address of the site, without a path: sitemap entries, canonical
   * links and share images need it. No domain is assumed when omitted.
   * @example 'https://docs.example.com'
   */
  url?: string
  /**
   * Folder of the domain that serves the site, such as '/my-tool'.
   * Omit when serving from the domain root.
   */
  basePath?: string
  /**
   * Default HTML and social-preview description of the site.
   * Pages with their own description keep it.
   * @defaultValue ''
   */
  description?: string
  /**
   * Primary language of the documentation, such as 'en' or 'pt-BR'.
   * Interface text is built in for English; translate it in _labels.json.
   * @defaultValue 'en'
   */
  lang?: string
  /**
   * Starting year shown in the footer. Must be a positive integer no later than
   * the current year. Omit to show only the current year. Earlier years form a
   * range, e.g. 2020–2026.
   */
  since?: number
}

/** Logo, optional label and actions in the shared navbar. */
export type RdxNavbar = {
  /**
   * Text beside the logo. Empty or omitted shows only the logo.
   * This does not change site.name or browser titles.
   * @defaultValue ''
   */
  title?: string
  /**
   * Image URL from public/, e.g. '/images/logo.png' or '/images/logo.svg',
   * or an imported React component accepting className. Pass the component
   * itself rather than JSX. Defaults to the RDX logo.
   * Images retain their proportions and original colors in both themes.
   * @example
   * logo: '/images/logo.png'
   * @example
   * logo: MyLogo
   */
  logo?: string | ComponentType<{ className?: string }>
  /** Absolute HTTP(S) repository URL. Omit to hide the GitHub button. */
  github?: string
  /**
   * Show the system/light/dark theme switcher.
   * @defaultValue false
   */
  themeToggle?: boolean
}

/** Reading features of the documentation pages. */
export type RdxDocs = {
  /**
   * Local documentation search in the navbar; no external service is required.
   * @defaultValue true
   */
  search?: boolean
  /**
   * Table of contents on documentation pages.
   * Hidden when a page has too few sections to navigate.
   * @defaultValue true
   */
  toc?: boolean
  /**
   * Absolute HTTP(S) edit URL up to the RDX project root, including the branch
   * and any monorepo subdirectory. Omit to hide "Edit this page".
   * @example 'https://github.com/example/project/edit/main'
   */
  editLink?: string
  /** Syntax highlighting for Markdown code blocks. */
  code?: {
    /** Project-relative TextMate JSON files keyed by the fence language. */
    languages?: Record<string, string>
    /** Bundled Shiki theme names for each site appearance. */
    themes?: {
      /** Theme of the light appearance. @defaultValue 'github-light' */
      light?: RdxCodeTheme
      /** Theme of the dark appearance. @defaultValue 'github-dark' */
      dark?: RdxCodeTheme
    }
  }
}

/** Bundled Shiki themes accepted by docs.code.themes. */
export type RdxCodeTheme =
  | 'andromeeda'
  | 'aurora-x'
  | 'ayu-dark'
  | 'ayu-light'
  | 'ayu-mirage'
  | 'catppuccin-frappe'
  | 'catppuccin-latte'
  | 'catppuccin-macchiato'
  | 'catppuccin-mocha'
  | 'dark-plus'
  | 'dracula'
  | 'dracula-soft'
  | 'everforest-dark'
  | 'everforest-light'
  | 'github-dark'
  | 'github-dark-default'
  | 'github-dark-dimmed'
  | 'github-dark-high-contrast'
  | 'github-light'
  | 'github-light-default'
  | 'github-light-high-contrast'
  | 'gruvbox-dark-hard'
  | 'gruvbox-dark-medium'
  | 'gruvbox-dark-soft'
  | 'gruvbox-light-hard'
  | 'gruvbox-light-medium'
  | 'gruvbox-light-soft'
  | 'horizon'
  | 'horizon-bright'
  | 'houston'
  | 'kanagawa-dragon'
  | 'kanagawa-lotus'
  | 'kanagawa-wave'
  | 'laserwave'
  | 'light-plus'
  | 'material-theme'
  | 'material-theme-darker'
  | 'material-theme-lighter'
  | 'material-theme-ocean'
  | 'material-theme-palenight'
  | 'min-dark'
  | 'min-light'
  | 'monokai'
  | 'night-owl'
  | 'night-owl-light'
  | 'nord'
  | 'one-dark-pro'
  | 'one-light'
  | 'plastic'
  | 'poimandres'
  | 'red'
  | 'rose-pine'
  | 'rose-pine-dawn'
  | 'rose-pine-moon'
  | 'slack-dark'
  | 'slack-ochin'
  | 'snazzy-light'
  | 'solarized-dark'
  | 'solarized-light'
  | 'synthwave-84'
  | 'tokyo-night'
  | 'vesper'
  | 'vitesse-black'
  | 'vitesse-dark'
  | 'vitesse-light'

/** Props of components/home.tsx, the page shown at '/' when homepage is true. */
export type RdxHomepageProps = {
  /** Deployment prefix for native asset URLs. Use docsHref directly with Next links. */
  basePath?: string
  /** Active language tag, such as 'en' or 'pt-BR'. */
  lang: string
  /** Documentation entry point for the active language. */
  docsHref: string
}

/** Props of a server components/home.tsx; client components receive no `t`. */
export type RdxTranslatedHomepageProps = RdxHomepageProps & {
  /** Translate a source phrase, falling back to the phrase itself. */
  t: (text: string) => string
}

/**
 * Portable search and sharing metadata, translated to Next.js by the runtime.
 * Root-relative asset URLs refer to files the project owns in public/.
 */
export type RdxSeo = {
  /** Optional people or organizations credited in the document's metadata. */
  authors?: {
    /** Author or organization name; independent of site.name. */
    name: string
    /** Optional absolute HTTP(S) profile or organization URL. */
    url?: string
  }[]
  /** Optional keywords emitted in the document's metadata. */
  keywords?: string[]
  /** Browser and device icons. Referenced files must exist in public/ or online. */
  icons?: {
    /**
     * Browser tab icon URL, or a list of icons with explicit sizes and MIME types.
     * @example '/favicon.ico'
     */
    icon?:
      | string
      | {
          /** Root-relative asset path or absolute HTTP(S) image URL. */
          url: string
          /** Icon dimensions, such as '96x96', or 'any' for a scalable icon. */
          sizes?: string
          /** Image MIME type, such as 'image/png' or 'image/svg+xml'. */
          type?: string
        }[]
    /**
     * Traditional shortcut icon link for browser compatibility.
     * @example '/favicon.ico'
     */
    shortcut?: string
    /**
     * Icon used when adding the site to the home screen on Apple devices.
     * @example '/apple-touch-icon.png'
     */
    apple?: string
  }
  /**
   * URL of an existing web app manifest describing the app's name, icons, etc.
   * RDX only emits the link; it does not generate the manifest or enable a PWA.
   * @example '/site.webmanifest'
   */
  manifest?: string
  /** Optional Open Graph link previews. No fixed URL is applied to every page. */
  openGraph?: {
    /** Site preview title; defaults to site.name. Docs pages use their page title. */
    title?: string
    /** Site preview description; docs use their page description or site.description. */
    description?: string
    /** Optional site name shown by platforms that support it. */
    siteName?: string
    /** Open Graph locale, e.g. 'pt_BR' (underscore), unlike HTML lang 'pt-BR'. */
    locale?: string
    /** Supported Open Graph content type for the documentation site. */
    type?: 'website'
    /** Preview images. Relative URLs are resolved against site.url. */
    images?: {
      /** Root-relative asset path or absolute HTTP(S) image URL. */
      url: string
      /** Actual image width in pixels; a positive integer. */
      width?: number
      /** Actual image height in pixels; a positive integer. */
      height?: number
      /** Accessible description of the image. */
      alt?: string
    }[]
  }
  /** Optional Twitter/X card metadata. */
  twitter?: {
    /** Text-oriented summary or a large-image preview card. */
    card?: 'summary' | 'summary_large_image'
    /** Site card title; defaults to site.name. Docs pages use their page title. */
    title?: string
    /** Site card description; docs use their page description or site.description. */
    description?: string
    /** Account associated with the site, usually '@account'. */
    site?: string
    /** Account credited as the creator, usually '@account'. */
    creator?: string
    /** Image URLs; root-relative paths are resolved against site.url. */
    images?: string[]
  }
}

/** Vercel Web Analytics, or the script tag given by another service. */
export type RdxAnalytics = 'vercel' | RdxAnalyticsScript

/** Script tag of an analytics service, loaded once on every page. */
export type RdxAnalyticsScript = {
  /**
   * Address in the tag's src: an absolute HTTP(S) URL or a path from public/.
   * @example 'https://cloud.umami.is/script.js'
   */
  script: string
  /**
   * Other attributes of the tag, exactly as the service shows them.
   * @example { 'data-website-id': 'your-website-id' }
   */
  attributes?: {
    [name: `data-${string}`]: string
    id?: string
    type?: string
    integrity?: string
    crossorigin?: string
    referrerpolicy?: string
  }
}

/** Internal configuration after validation and application of RDX defaults. */
export type ResolvedRdxConfig = {
  site: RdxSite & { description: string; lang: string }
  navbar: RdxNavbar
  homepage: boolean
  docs: RdxDocs & { search: boolean; toc: boolean }
  theme: 'system' | 'dark' | 'light'
  seo: RdxSeo
  analytics?: RdxAnalytics
  /** Activated plugins, in declaration order. */
  plugins: RdxPlugin[]
}
