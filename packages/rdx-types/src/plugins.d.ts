import type { ResolvedRdxConfig } from './config'

/** A content language of the i18n plugin; its folder is the tag in lower case. */
export type RdxLocaleDefinition = {
  code: string
  /** Name in the language menu. Defaults to the language's own name. */
  label?: string
}
export type RdxLocalizationOptions = {
  /**
   * Languages besides site.lang, e.g. ['pt-BR', 'es-ES']. Use an object to
   * choose the name in the language menu, including the primary language's.
   */
  locales: (string | RdxLocaleDefinition)[]
  /** Absolute HTTP(S) URL for community translations, e.g. the repository's locale/ directory. */
  contributionUrl?: string
}
export type RdxLocale = {
  code: string
  label: string
  /** Public URL segment: the tag in lower case. */
  path: string
  /** Directory in locale/; the primary language uses docs/ and has none. */
  folder?: string
}
export type RdxLocalization = {
  defaultLocale: string
  locales: RdxLocale[]
  /** Current contribution destination, shared across languages and editions. */
  contributionUrl?: string
}
/** Language inventory frozen for one content source/edition. */
export type RdxSourceLocalization = RdxLocalization & {
  docs: Record<string, string>
}

export type RdxSnapshotContext = RdxPluginContext & {
  version: string
  /** New primary snapshot directory, relative to the project. */
  snapshotDir: string
}
/** Hooks declare files/trees; the snapshot owner copies them in one transaction. */
export type RdxSnapshotContribution = {
  directories?: { sourceDir: string; snapshotDir: string }[]
  files?: { filename: string; content: string | Uint8Array }[]
}

/** A separate documentation tree exposed below /docs/<routePrefix>. */
export type RdxContentSource = {
  id: string
  label: string
  docsDir: string
  routePrefix: string
  badge?: string
  /** Canonical route prefix to redirect this historical source to. */
  redirectTo?: string
  /** Canonical snapshot label, including when this source is a redirect alias. */
  version?: string
  /** Retained identity metadata for a replaced snapshot; its content is not served. */
  previousSnapshot?: { version: string; docsDir: string }
  /** Internal localized view; the original source/edition identity is unchanged. */
  basePath?: string
  fallbackDocsDir?: string
  fallbackOnly?: boolean
  /** Internal source-language inventory; snapshot values are immutable. */
  localization?: RdxSourceLocalization
}

export type RdxPluginContext = {
  rootDir: string
  command: string
  config: ResolvedRdxConfig
}

export type RdxPluginCommand = {
  name: string
  description: string
  run: (context: RdxPluginContext & { args: string[] }) => void | Promise<void>
}

/** Hooks run only for explicitly configured plugins, in declaration order. */
export type RdxPlugin = {
  name: string
  apiVersion: 1
  setup?: (context: RdxPluginContext) =>
    | {
        sources?: RdxContentSource[]
        runtimeFiles?: string[]
        localization?: RdxLocalizationOptions
        /**
         * Route prefix of a contributed edition that readers get instead of
         * the live docs. Requests for the live docs redirect there temporarily.
         */
        liveRedirect?: string
      }
    | void
    | Promise<{
        sources?: RdxContentSource[]
        runtimeFiles?: string[]
        localization?: RdxLocalizationOptions
        /**
         * Route prefix of a contributed edition that readers get instead of
         * the live docs. Requests for the live docs redirect there temporarily.
         */
        liveRedirect?: string
      } | void>
  commands?: RdxPluginCommand[]
  /** Synchronous, declaration-only hook. It must not write or reserve paths. */
  snapshot?: (context: RdxSnapshotContext) => RdxSnapshotContribution | void
}

export type RdxProject = {
  rootDir: string
  config: ResolvedRdxConfig
  sources: RdxContentSource[]
  commands: RdxPluginCommand[]
  /** Project-relative files needed when serving deployed documentation. */
  runtimeFiles: string[]
  /** Parsed project-owned TextMate grammars, registered under their fence names. */
  syntaxGrammars?: { name: string; scopeName: string; patterns: unknown[] }[]
  localization?: RdxLocalization
  /** Selected locale on a request-scoped view, never a global mutable setting. */
  locale?: RdxLocale
  /** The selected language's `_labels.json`: interface text and category names. */
  labels?: RdxLabels
}

/**
 * Project-owned translations keyed by the English interface text or the
 * primary-language category name. Empty values keep the original text.
 */
export type RdxLabels = {
  interface: Record<string, string>
  categories: Record<string, string>
}
