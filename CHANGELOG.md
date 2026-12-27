# Changelog

## Unreleased

## 8.0.0 — Prepared

- Show blank lines in highlighted code blocks.

  - Blank lines between code lines keep their full height instead of collapsing.
  - The final newline of a block still adds no empty row.

- Group the options of `rdx.config.ts` by subject.

  - The groups are `site`, `navbar`, `homepage`, `docs`, `theme`, `seo`,
    `analytics` and `plugins`. RDX 7 options stop with an error that names their new place.
  - Search and the table of contents are on by default.
  - `homepage: true` shows `components/home.tsx`. The built-in homepage was
    removed.
  - The languages plugin lists only the additional languages, by tag, and fills in
    their names. Translation folders are always named after the tag.
  - `versionsFile` and `versionsDir` were removed from the versioning plugin.
  - `navbar.github` takes the repository address; without it there is no button.

- Use your own React components in `.mdx` pages.

  - Named exports of `components/mdx.tsx` are available in every page, without an
    import or an option in `rdx.config.ts`.
  - Props accept text, numbers, `true`, `false`, lists, and objects. Pages still do
    not run JavaScript.
  - `rdx check` and `rdx build` stop on unknown components and on code that RDX
    used to remove from pages without a message.
  - With the versioning plugin, each edition keeps its own copy of the components.

- Report mistakes in the frontmatter of pages.

  - `rdx check` and `rdx build` stop when a field has a value RDX cannot use, such as
    `order: "2"` or `highlighting: importnt`. These values used to be ignored.
  - Unknown fields show a warning, with a suggestion when the name is close.
  - `link_position` was removed: rename it to `order`. Published editions keep
    their order and are not checked.

- Compile pages with `@mdx-js/mdx` instead of `next-mdx-remote`, which is no longer maintained. Pages render the same and still never run JavaScript. An error in a page now names the file and shows the line.

- Draw diagrams with Mermaid 13.

  - The first diagram of a page downloads over 90% less code and appears sooner.
  - The hand-drawn style, `look: handDrawn`, keeps working.
  - Sizes, spacing and line routes differ from Mermaid 12: review your diagrams.
  - `rdx-ui` no longer installs `cose-base` and `layout-base`.

- Require Node.js 24.11+ (24.x) or 26.13+ (26.x). Node.js 22 is no longer
  supported.

- Keep the navbar and the sidebar in place when readers change pages.

  - In generated projects, following a link replaces only the document and its
    table of contents. A long sidebar keeps its scroll position.
  - A link cut by the edge of the sidebar moves just enough to be read in full.
  - Each edition has its own route in `.rdx/`, prepared by the `rdx` command.

- Limit `@lexibase/rdx/ui/` to a documented list of components.

  - Buttons, cards, dialogs, tabs, the homepage and other general components keep
    their paths until the next major.
  - The navbar, sidebar, search and other parts of the site are internal and can no
    longer be imported.

- Show Steps as a numbered list with `:::steps{list}`.

  - Every step stays visible, with its number in a circle and a line to the next.
  - Step titles become page sections: they appear in the table of contents and in
    search, and have their own links.
  - `:::steps` keeps the interactive card.

- Count visits to your documentation with the new `analytics` option.

  - `analytics: 'vercel'` turns on Vercel Web Analytics, without installing a package.
  - `analytics: { script, attributes }` adds the script tag of another service, such
    as Umami or Cloudflare.
  - Visits are counted only on the published site, never in `rdx dev`.

## 7.4.0 — Prepared

- Update lucide-react, motion and postcss to their latest releases.

- Choose where to host the documentation when creating a project.

- The creator asks for the host and adds its configuration file: `vercel.json`,
  `netlify.toml` or `render.yaml`. Choose Other to add none.
- `--hosting <host>` answers it in scripts. Without a terminal and without the
  option, no file is added.

- Support deployments on Netlify.

- Netlify builds now receive a copy of `public/` instead of a link to it, which
  its Next.js adapter could not publish.

- Fix project creation and `rdx add` with npm 12.

- Both commands stopped with `EALLOWSCRIPTS` when the user's npm configuration
  had an `allow-scripts` entry.

- Wrap long lines in every code block at once.

- The wrap-lines action in any code block or diagram source now applies to all
  of them, and the block being read stays in place on the screen.
- The browser remembers the choice across pages and visits, and applies it
  before the page appears.

## 7.3.0 — Prepared

- Keep `rdx.config.ts` tidy when `rdx add` activates a plugin.

- A plugin list written one entry per line gets the new plugin on its own line,
  with the same indentation, instead of after the previous plugin's closing.
- The new import no longer leaves an extra blank line before the configuration.
- When `package.json` pins `@lexibase/rdx` to an exact version, the plugin is
  installed at an exact version too, instead of with a `^` range.

- Require cross-spawn 7.1.2 or later, which fixes command injection advisories on
  Windows (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f). The CLI
  and the project creator use it to run your package manager.

Update Shiki, lucide-react and tailwind-merge to their latest patch and minor
releases. The supported Next.js range is unchanged.

- Update motion to 15. Steps and the mobile menu animate as before.

- Warn readers and authors when a translation falls behind its original page.

- `rdx i18n mark <file...>` (or `--all`) records in the translation's
  frontmatter a `sourceHash`: a fingerprint of the original's title, description
  and content. Line endings and trailing spaces do not count.
- When the original changes afterwards, the translated page opens with an
  **Outdated translation** Callout linking to the original and, with
  `contributionUrl`, to **Translate this page**. The translation stays as
  written.
- `rdx check` reports `[warning: outdated-translation]` for each live
  translation behind its original. Translations without `sourceHash` are not
  compared.

- Show only published editions with `versioning({ live: false })`.

- In production, the live documentation leaves the edition dropdown, search,
  the sitemap and `llms.txt`. `/docs/...` redirects temporarily to the same
  page in the current published edition.
- `rdx dev` still shows the live documentation for previewing the next release.
- The build fails with a clear message while no edition is active.
- Plugins can return `liveRedirect` from `setup` to replace the live docs with
  one of their editions.

## 7.2.1 — Prepared

- The diagrams example page in new projects no longer says the wrap-lines button
  is limited to phones; it is available on every screen since 7.2.0.

- Make Steps fit its content and stop diff blocks from ending with an empty row.

- Steps takes the height of the current step instead of the tallest one, uses
  the full content width, and moves its previous and next controls to arrow
  buttons beside the progress bars. That header stays in view while a long step
  scrolls by. The left and right arrow keys change steps from anywhere in the
  card.
- Diff blocks no longer draw an empty row for the closing newline. The copied
  patch keeps it.

- Let Markdown table cells wrap, so tables fit the 720px page.

- Cell text wraps like a paragraph instead of staying on one line, so a
  description column no longer makes the table scroll sideways.
- A single code token in a cell, such as a setting name, stays whole; longer
  code with spaces wraps between words. Tables that still need more room scroll
  inside their own area, as before.

## 7.2.0 — Prepared

- Show the wrap-lines action on every screen and name new sites after the project.

- The wrap-lines action in code block and diagram source headers is no longer
  limited to small screens. Wrapping still starts off.
- `getMdxComponents` accepts `{ wrapCode: true }` to start code blocks wrapped.
- `create-rdx` sets `metadata.applicationName` to the project name, exactly as
  typed, instead of `My documentation`.
- The **Open in Claude** and **Open in ChatGPT** prompt reads naturally with any
  site name. Its English text changed, so a translation of the previous prompt
  in `_labels.json` must be translated again; `rdx check` reports the old entry.

- Give documentation pages a calmer, symmetric layout.

- Page content is at most 720px wide, a more comfortable line length. Code
  blocks wrap or scroll and tables scroll sideways as before.
- On wide screens, the page sits in the middle of the window, with the sidebar
  and the table of contents beside it, like a book. Scrolling over the empty
  space beside the sidebar scrolls the page.
- The sidebar no longer has a dividing line or separators between categories.
  The sidebar and the page fade in and out at their top and bottom edges while
  scrolling.
- With a table of contents on the page, **Edit this page** sits under the list
  instead of at the end of the page.
- The sidebar opens scrolled to the current page.
- Changelog entries use the same 720px width and, on wide screens, the same
  centered position as documentation pages.
- The documentation version button keeps one width across editions, so the
  navbar no longer shifts when readers switch versions.
- The default homepage preview drops its sidebar divider, matching the pages.
- `@lexibase/rdx-next` now requires `@lexibase/rdx-ui` 4.2.0 or later, which
  provides the new page width and scroll fade.

- Show the table of contents on the page.

- With `TOC: true`, large screens show the **On this page** list beside the
  content instead of marks that open a panel on hover.
- A line along the list steps in beside nested headings and fills with the
  highlight color as the reader moves down the page.

- Polish code blocks and the mobile drawer.

- The wrap-lines action in code block and diagram source headers is highlighted
  while wrapping is on.
- On phones, the documentation drawer button points left, toward where the
  drawer opens, and its close button points right, toward where it leaves.
  **Documentation pages** in the main menu shows a book icon.

## 7.1.0 — Prepared

- Point AI coding agents to the documentation of the installed RDX version with bundled Markdown docs, a managed `AGENTS.md` and `llms.txt` indexes for the site and each edition. Add Open in Claude and Open in ChatGPT to the page menu, and start new projects as a Git repository.

## 7.0.0 — Prepared

- Translate interface text and sidebar category names with one `_labels.json` catalog per language, managed by `rdx i18n sync`. Interface text is built in for English only, and `_category.json` is no longer read. Add a mobile navigation drawer, and let `create-rdx` set the primary language.

## 6.6.6 — Prepared

- Fix validation of generated and localized links, semantic ordering of changelog releases, disabled tabs in Markdown and exports, UTF-8 BOM homepage catalogs, and footnote heading links in search and documentation checks.

## 6.6.5 — Prepared

- Report duplicate section anchors with their source locations while preserving distinct IDs for repeated headings.

## 6.6.4 — Prepared

- Detect capitalization mismatches in public asset paths on every operating system and suggest the exact URL.

## 6.6.3 — Prepared

- Align the starter and framework with the Next.js 16.4.6 minimum already required by the runtime and UI.

## 6.6.2 — Prepared

- Restore pnpm 12 installation progress and ship starter documentation that passes rdx check without warnings.

## 6.6.1 — Prepared

- Copy the changelog RSS feed URL and confirm when it has been copied.

## 6.6.0 — Prepared

- Improve `rdx check` with link suggestions, JSON reports, warning limits, and baselines. Include a check script in new projects.

## 6.5.1 — Prepared

- Reject executable frontmatter when indexing or loading Markdown and MDX documentation.

## 6.5.0 — Prepared

- Add page prerequisites and related links, show the last updated date on documentation pages, and support redirects from former document URLs.

## 6.4.0 — Prepared

- Add an optional changelog plugin for publishing Markdown release notes. Readers can filter by badge, copy a release link or its Markdown, and follow new releases through RSS. RDX validates release note links and local assets during checks and builds. The navbar underlines the current section.

## 6.3.1 — Prepared

- Fix documentation search for sites that use i18n. The search index accepts
  routes in the active language, and selecting a result opens it under the
  configured deployment base path.

## 6.3.0 — Prepared

- Support hosting RDX sites under an optional `basePath`. Generated links, assets,
  search, Markdown exports, and metadata follow the deployment prefix, including
  sites that use language and version selectors. Document how to route multiple
  RDX projects from one domain on Vercel.

## 6.2.0 — Prepared

- Add rdx i18n sync to create and update homepage translation catalogs without overwriting existing translations. Improve spacing between footer credits.

## 6.1.0 — Prepared

- Add rdx delete for documentation versions, including frozen translations and superseded redirects. Warn when the homepage translation report cannot analyze a use of t().

## 6.0.0 — Prepared

- Translate a shared homepage through locale catalogs, with per-phrase fallback, translation diagnostics, localized social metadata, and hreflang links. Migrate per-language home.tsx files to home.json and keep the layout in components/home.tsx.

## 5.2.0 — Prepared

- Support localized homepages through `locale/<folder>/home.tsx`. Fall back to the primary homepage while preserving the selected language and documentation links.

## 5.1.2 — Prepared

- Load a new document when switching languages or opening the original language
  from a translation fallback. The selected theme initializes normally without
  the React script warning.

## 5.1.1 — Prepared

- Serve localized documentation entry points such as `/en/docs` and
  `/pt-br/docs`, including when the homepage redirects to the primary language.
  Document the folder-based translation structure and sidebar ordering.

## 5.1.0 — Prepared

- Register project-owned TextMate grammars for Markdown code fences and select
  bundled Shiki themes for light and dark mode. Omitted themes keep the GitHub
  defaults, and grammar files are included in the deployment trace.

## 5.0.1 — Prepared

- Fix missing Markdown export and llms.txt routes in generated projects, include
  last updated dates when available, and refresh the starter documentation. Space
  diff markers, keep page descriptions neutral, and hide sidebar scrollbars while
  preserving scrolling.

## 5.0.0 — Prepared

- Add interactive Steps, section permalinks, edit links, Markdown exports, llms.txt, page copying, and sidebar highlights. Simplify sidebar ordering with order and optional navTitle.

## 4.2.2 — Prepared

- Refine creator terminal output: redraw progress frames
  without clearing the line between writes, and summarize confirmed optional
  platform skips while preserving required-package and engine diagnostics.

## 4.2.1 — Prepared

- Remove the unused private `@rdx/types` compatibility package and obsolete type
  aliases. Keep shared declarations in `@lexibase/rdx-types`.

- Automate release planning and preparation with Changesets, independent package
  versions, template alignment, changelog promotion, publication checklists and
  formatted documentation snapshots. Keep full release validation in CI and
  preserve manual control of commits, tags and publication.

- Show pnpm installation progress through RDX's own terminal renderer: an activity
  spinner, real package-linking progress, elapsed time, cache/download counts,
  visible diagnostics and plain status lines in non-interactive logs.

## 4.2.0 — Prepared

- Ship Mermaid's complete official browser distribution inside the UI package,
  preserving lazy diagram loading and license notices while reducing production
  installation dependencies. Keep the shared shadcn/ui components and APIs.

- Prepare new npm and pnpm projects directly through their installed RDX
  executable, avoiding a second package-manager startup and dependency preflight.
  Preserve Yarn's execution environment and existing pnpm approvals. Show timed
  creation stages and periodic activity messages while installation is running.

- Accept public image paths in `navbar.logo` alongside React logo components.
  Preserve image proportions across the navbar, built-in homepage, and 404 pages;
  report missing logo assets through `rdx check` and production builds.

- Support `.md` pages alongside `.mdx`, including Markdown components, relative
  document links, static checks, search, localized content, and version snapshots.
  Reject duplicate page routes across the two extensions.

## 4.1.0

- Add optional i18n contribution links through `contributionUrl`: a shared
  language-menu action and a missing-translation Callout action, with localized
  labels and accessible external-link behavior. Keep the current contribution
  destination across editions without modifying snapshot metadata.

- Add assisted `rdx add i18n` setup using the existing primary language and a
  prompt for additional language tags, or `--locales` for scripts. Reuse the
  official plugin installer across npm, pnpm and Yarn; preserve configured
  languages, dependency ranges and authored translations on repeated runs.
  Prepare translation directories and localized runtime routes without changing
  the main creator's project-name prompt.

- Integrate multilingual content with optional versioning through generic snapshot
  contributions. Freeze language identities and translated trees per release;
  publish all languages atomically, preserve old primary-only snapshots and
  same-major language redirects, and keep search and fallback within the selected
  edition. Archive and restore retain every language together.

- Add the optional multilingual content plugin:
  language-prefixed routes, a shared Base UI selector, primary-page fallback
  notices, translated navigation, isolated search and localized metadata.
  Keep existing projects unchanged without plugin activation. Validate locale
  declarations, translated counterparts and localized production builds.

- Run documentation checks automatically before `rdx build` prepares the runtime
  or starts Next.js. Stop builds on broken pages, anchors, local assets or syntax
  errors. Apply the same validation to the development website's build.

## 4.0.0 — Prepared

- Keep the existing UI visuals at 3.2.1 and versioning commands at 1.2.1;
  these patches align dependencies with types/core 2.0.0. The framework,
  Next adapter and creator ship at 4.0.0, with generated projects pinned to 4.0.0.
- Add `rdx check` for static documentation links, heading fragments and local
  assets, with aggregated file/line/column diagnostics and nonzero error status.
  Check live, published and archived sources without generating the runtime or
  evaluating documents. Share heading IDs with search and preserve host aliases.
- Include the official documentation check in workspace validation and repair
  stale code-block reference links in live and 3.2.0 upgrade guides.
- Generate sitemap.xml and robots.txt from the configured public URL and apply
  automatic indexing directives to published, live and archived documentation.
  Exclude redirect aliases and internal search from search engine indexes while
  preserving access and edition-specific documentation search.
- Breaking: remove metadata.robots from the public configuration. Remove this
  field from existing configurations; indexing is now managed by RDX.
- Let completed development setup tasks release inherited output handles without
  treating them as running services or blocking watcher and website startup.

## 3.2.0

- Wait for Windows test-server closure before treating taskkill worker races as
  cleanup failures. Continue reporting shutdown failures when the server is alive.

- Publish one documentation edition per major. Patch and minor releases advance
  its number and content from live docs; new majors preserve previous editions.
  Keep Canary/Current independent, retain historical files, and redirect replaced
  URLs to the current edition of their major without duplicate menus or indexes.
  Preserve archive state and reject reused labels or downgrades within a major.

- Wrap long sidebar labels and category names within the available width,
  preserving complete text and keyboard navigation at narrow viewport sizes.

- Share a localized skip-to-content link between the official site and generated
  projects. Include the document heading in its focus target and provide the
  same keyboard destination on the homepage.

- Render complete Markdown keyboard shortcuts such as `:kbd[Ctrl + K]` using
  shared shadcn keys and a single localized text alternative. Preserve separate
  key syntax, literal plus keys, search text and tab clipboard content.
  Give explicitly named KbdGroup compositions a group role that supports naming.

## 3.1.0

- Keep production timeout checks valid when a slow process has not printed its
  startup log before the deadline, while checking cleanup for initialized processes.

- Add an interactive highlight palette preview to the RDX website homepage,
  using shared documentation components and copyable project CSS.

- Load an optional project-owned rdx.css, with --rdx-highlighting overrides for
  links, focus and selected states in light and dark themes without replacing
  user files or changing the approved default theme.

- Add optional versioning commands `rdx archive` and `rdx unarchive` to move
  existing editions between manifest lists while preserving snapshots and URLs.
  Restored editions do not replace the current published version.
- Support horizontal touch swipes between adjacent mobile documentation pages,
  preserving vertical scrolling, selection, interactive content and edge gestures.

- Limit smooth document scrolling to the TOC's desktop breakpoint so it does
  not compete with mobile page transitions.

- Add directional mobile document transitions to previous/next and sidebar
  navigation, preserving desktop behavior and reduced motion preferences.

- Animate mobile code preview expansion and collapse with Motion, honoring
  reduced motion preferences and retaining full source copying.

- Restore Motion-based mobile sidebar entry/exit from the left in the shared
  theme, using the shadcn Base UI Sheet. Keep navigation visible through exit,
  support Escape, focus restoration and responsive closure, and honor reduced
  motion preferences.

- Support `{disabled}` on Markdown tab headings, select the first enabled tab,
  and omit unavailable panels from rendering/search. Update current guides and
  starter examples to teach component authoring through Markdown.

- Render Mermaid fences as diagrams with theme-aware colors, source preview,
  definition copying and expansion through the shared shadcn Code Block/Dialog.
  Load the renderer on demand and retain readable source on errors or without JS.

- Add Markdown authoring for Callouts (`> [!NOTE]` and the existing variants),
  Tabs (`:::tabs`), Accordion (`:::accordion`), and keyboard keys (`:kbd[Ctrl]`).
  Render the shared components, preserve JSX usage and document links, and index
  panel content under reachable search sections.

- Use thin native scrollbars throughout the shared documentation theme.

- Automatically preview long Markdown code blocks on mobile with the official
  shadcn footer's localized Show more/Show less action. Desktop and short blocks
  remain fully visible; copying retains the complete source.

- Add automatic folder and extension-based file icons to folder code blocks.
  Accept ASCII tree prefixes alongside indented lists, preserving literal names
  and copying the Unicode text diagram without icon markup.

- Support `lineNumbers` and `startLine` in Markdown fences through the official
  shadcn Code Block composition, preserving blank lines, wrapping and clipboard
  output across highlighted code, plain text, diff and folder blocks.

- Support optional `title="filename"` metadata on Markdown code fences, using
  the shadcn CodeBlockTitle header without changing highlighted or copied code.

## 3.0.0 — 2026-10-26

### Breaking changes

- The React `CodeBlock` export now uses the complete shadcn composition, with a
  div root and separate content, header, actions and footer components. Direct
  callers of the former pre wrapper can use `MdxCodeBlock` or compose the official
  components. Markdown fences require no migration.
- `DialogContent` uses the official centered layout and close-button options.
  Custom compositions can set their own position, width and padding. The built-in
  search preserves its existing layout through explicit props.
- The runtime requires UI ^3.0.0; the main framework selects matching releases.

### Included

- Publish the 3.0.0 documentation snapshot with the React component migration
  guide, retaining the 2.0.0 and 1.0.1 snapshots and Canary.

- Open Markdown images in responsive shadcn dialogs with localized controls,
  keyboard navigation and focus restoration. Linked images keep their navigation.

- Add the shadcn wrap-lines action to Markdown code block headers, with independent
  per-block state, localized labels, and unchanged clipboard output.

- Add Git-style `diff` fences with added, removed, and hunk line backgrounds,
  preserving the full patch when copying.
- Add `folder` fences that turn indented lists into directory diagrams and copy
  the generated tree, with localized header labels and safe text rendering.
- Install the complete shadcn/ui Base UI Code Block, official highlighter and
  useHighlightedCode hook. Integrate Markdown separately, using CodeBlockLine
  variants for diffs and the official copy button with localized feedback.
- React composition uses the official CodeBlock root API; custom callers of the
  former pre wrapper can use MdxCodeBlock. Markdown fences remain automatic.

Core 1.2.0, optional versioning 1.0.2, and UI, runtime, framework and creator
3.0.0 are published and registry-verified. Types remain at the published 1.1.1.
The documentation snapshot follows package publication.

## 2.0.0 — Published

### Breaking change

- Remove the published ButtonLink module. Replace its imports with Button from
  the button module and pass href for navigation. Preserve variant and size when
  keeping custom styling. The runtime now requires UI ^2.0.0.

### Included

- Snapshot the official documentation at 2.0.0, retaining Canary and the 1.0.1
  release, with a guide for upgrading existing projects.

- Share the development website's custom 404 layout with generated projects,
  including navigation, translated guidance, and a documentation return link.

- Translate built-in interface labels from `lang`, with English and Brazilian
  Portuguese catalogs, predictable fallback, and consistent server/client rendering.
- Localize search, heading navigation, copy feedback, version notices, credits,
  empty states, and accessible labels without changing authored documents.

- Use each documentation page's title and description in Open Graph and Twitter
  previews, preserving configured social images, locale, and card settings.

- Consolidate navigation in Button with native link semantics and remove ButtonLink.

- Render Markdown tables with the shadcn/ui base-nova Table components while
  using its default visual style, Markdown alignment and keyboard scrolling.
- Add shadcn/ui Kbd and KbdGroup to MDX and public component exports, with
  keyboard shortcut examples in the official documentation and generated projects.

Types/core 1.1.1, optional versioning 1.0.1, and UI, runtime, framework and creator
2.0.0 are published. Exact versions and latest tags were verified against the npm
registry before preparing the component release.

## Runtime/framework 1.2.2 and creator 1.2.3 — 2026-10-25

- Exclude internal Next.js build output from Tailwind sources, preventing
  serialized selectors from generating invalid CSS during development after a build.
- Resolve PostCSS plugins from the runtime package so development workers can
  load the UI plugin when a project depends only on the main framework package.
- Include a project-root TypeScript configuration in generated projects so local
  React components and configuration imports use JSX and bundler resolution
  independently of a parent monorepo's compiler settings.
- Document custom SVG logos, favicon configuration and project-owned components
  organized in `components/`, including `components/home.tsx`.

Runtime and main framework 1.2.2 and creator 1.2.3 are published. Creator 1.2.3
selects framework 1.2.2; UI, core, types and versioning stayed at their existing
versions. Verified against the npm registry.

## Layout patch — Published

- Preserve the centered documentation layout when a consumer's `.gitignore`
  excludes nested `dist` directories by registering the compiled runtime entry
  directly with Tailwind.
- Verify runtime spacing and width rules in generated production CSS and cover
  consumer ignore patterns in layout regression tests.
- Prepare runtime and main framework 1.2.1, with creator 1.2.2 selecting the
  corrected framework. UI, core, types and versioning versions remain unchanged.

## Creator 1.2.1 — Published

- Consolidate existing exact RDX release approvals before and after pnpm workspace
  installation, preventing older entries from shadowing approvals added by pnpm.
- Cover legacy workspace policies, first-install approvals, preservation of
  unrelated rules and repeatable creation in creator regression tests.
- Check staged formatting without rewriting unrelated working files during commits.

Only `@lexibase/create-rdx` changed version for this patch. Its generated projects
select framework 1.2.0.

## 1.2.0 — 2026-10-24

- Add shared footer branding with a Powered by RDX repository link.
- Add optional `metadata.since` for footer year ranges without repeating equal years.
- Fill generated configuration with the project creation year as an editable number.
- Resolve the generated application's build root from the real Next.js installation
  so pnpm workspace projects can compile dependencies stored above `apps/web`.
- Use the same root for Turbopack and dependency tracing while retaining explicit
  documentation content includes.

The framework, runtime and creator 1.2.0, along with core, types and UI 1.1.0,
are published. The runtime requires UI ^1.1.0 for the shared footer component.
Versioning remained at 1.0.0.

## 1.1.0 — 2026-10-24

- Add `@lexibase/rdx` as the main framework entry, with configuration, CLI,
  runtime, styles and typed per-module UI exports.
- Generate projects with one direct framework dependency; updates select the
  compatible internal runtime and UI through the main package.
- Keep optional versioning separate and preserve direct runtime/UI integrations.
- Add installed-archive tests for a main-package update that introduces a new UI
  component without changing the runtime implementation.

`@lexibase/rdx`, `@lexibase/rdx-next` and `@lexibase/create-rdx` were published
at 1.1.0. The creator pins the main framework; its dependencies select runtime
1.1.0 and UI 1.0.0. Other packages remained unchanged.

## 1.0.1 — 2026-10-24

### Fixed

- Generated documentation pages now provide their title and description through
  Next.js `generateMetadata`, including version roots and archived snapshots.
- Browser titles use the document name with `metadata.applicationName` as the
  suffix. Missing descriptions use the site description; missing titles use the
  indexed filename fallback. Missing documents retain their 404 response.
- Installed-archive HTTP tests verify document metadata instead of accepting only
  the site name, and distinguish live metadata from snapshot metadata.

### Documentation

- Prepare the 1.0.1 documentation snapshot alongside the live Canary edition.

Only `@lexibase/rdx-next` and `@lexibase/create-rdx` were published at 1.0.1.
The creator pins the corrected runtime; other packages remained at 1.0.0.

## 1.0.0 — 2026-10-24

First stable npm release.

### Included

- Interactive scoped project creator: `npm create @lexibase/rdx`.
- Generated internal Next.js application in `.rdx/`.
- File-based MDX pages and categories, ordering and version-aware relative links.
- Shared minimal theme built on Next.js, Tailwind CSS and shadcn/ui Base UI.
- Highlighted code blocks with icon-only copying, Callouts, Tabs and Accordion.
- Responsive tables, quotations and shared Markdown styling.
- Opt-in local search, floating TOC and configurable homepage components.
- Typed, validated configuration with site metadata and optional navbar actions.
- Optional versioning plugin with explicit activation, snapshots and archives.
- Public assets, production tracing and standalone installed-package tests.
- Linux/Windows CI, local workspace watching and coordinated process shutdown.
- MIT code/examples/starter templates and CC BY 4.0 official documentation prose.

### Changes from the betas

- Require `metadata.applicationName` instead of root `title`.
- Remove configurable live `docsDir`; live documentation always uses `docs/`.
- Use the canonical `RDXConfig` type; retain `RdxRuntimeConfig` as an alias.
- Require Node.js 22.18+ (22.x) or 24.11+ (24.x), including generated projects.
- Use Base UI `render` composition instead of Radix `asChild` in shared UI.
- Block MDX JavaScript expressions and expression attributes. Use registered
  components with literal attributes; React files such as `home.tsx` remain code.
- Remove empty UI hook/context export placeholders, including the misspelled
  `contenxts` path. No modules were available through those placeholders.
- Show the live-edition divider only when content follows, without duplicating
  the boundary before an archived group.

### Upgrade

Update installed runtime/UI packages rather than rerunning the creator over an
existing site. Update the optional plugin if installed, review configuration
changes, then build and test before deploying. Preserve your source files and
snapshots; `.rdx/` is generated and is not a customization directory.

## Historical development notes

The following entries preserve the project's pre-publication development history.
Their 2.x labels were used before the first stable framework distribution; they
are not additional released documentation editions on the first-release website.

## 2.1.1 (2025-09-22)

- Add Husky pre-commit hook to enforce formatting before commits.
- Add `prettier-plugin-tailwindcss` to auto-sort Tailwind classes during formatting.
- Extract `prettier` config into standalone `@rdx/prettier-config` inside `config/`, removing `.prettierrc` from project root.
- Move `ts-config` and `eslint-config` into `config/` to separate what is tooling from logic.
- Move `loaders` into `rdx-core` and delete `rdx-loaders` from standalone package.
- Add `rdx-core` package.
- Updated `layout.tsx` to safely access `github.url` via optional chaining.
- Applied fallback to `'system'` theme when `config.theme.defaultTheme` is undefined.
- Replaced hardcoded author name in `DocFooter` with dynamic `config.author` value.
- Improved rendering logic with safe access to `navbar.item`.
- Introduced fallback `defaultHref` based on current version.
- Refactored `NavbarLinks` to enforce reserved behavior for `"Docs"` link.
- Improved conditional rendering for `showToggleMode` with optional chaining.
- Replace legacy `githubButton` and `githubUrl` usage with `github.visible` and `github.url`.
- Refactored `NavbarActions` to use structure `github` config with safe access adn early return.
- Improved JSDoc descriptions across config fields for consistency and precision.
- Made `navbar.items`, `navbar.title`, and `navbar.actions` optional for better config ergonomics.
- Refined `RDXConfig` type definitions for improved clarity and flexibility.
- Replaced legacy `githubButton` and `githubUrl` with structured `github` object.
- Refactored GitHub action config to structured format.

- Updated `versions.json` structure to include `active` and `archived` arrays.
- Adjusted `getParsedVersions()` to parse and categorize versions.
- Updated dropdown UI to visually separate archived versions.
- Applied muted styling and line-through to archived items.
- Improved accessibility and clarity for version selection.
- Extracted version logic into `VersionBanner` component.
- Moved header rendering logic into `DocHeader` component.
- Delegated navigation and footer rendering to `DocFooter` component.
- Removed inline logic from `DocPage` for version status, navigation, and metadata.
- Improved readability and maintainability of the documentation layout.
- Added accessibility attributes to close button in mobile sidebar.
- Added Animation from `MobileSideBar`.
- Added `aria-current="page"` to active sidebar links for better accessibility.
- Extracted `SidebarCategory` component from `DesktopSidebar` for improved reability and testability.
- Componentized `Navbar` into `NavbarLogo`, `NavbarLinks`, and `NavbarActions`, for improved readability and maintainability.
- Extracted `ExternalLink` into standalone component for cleaner separation of external link logic in dropdown.
- Modularized `DropdownVersion` component by extracting `DropdownTrigger`, `VersionGroup`, and `LoadingButton` for improved readability and reusability.
- Promoted `LoadingButton` to global component in `@rdx/ui`, ensuring consistent loading behavior across the design system.
- Extracted `VersionItem` into reusable component to reduce duplication and improve readability in `DropdownVersion`.
- Replaced inline icon resolution in `DropdownVersion` with memoized factory instance.
- Centralized icon mapping logic (`iconMap`) to improve maintainability and visual consistency.
- Extracted `getIconByLabel` into factory function for cleaner reuse across components.
- Refactor Navbar to consume configuration `rdx.config.ts`.
- Added `ModeToggle` button for switching between light and dark themes.
- Layout now uses `rdx.config.ts` for metadata, theme, and navbar configuration.
- Created `rdx.config.ts` for centralized site configuration and branding.
- Added typed config interface (`RDXConfig`) for use in `rdx.config.ts`.
- Updated version reference in doc page to use `versionsRaw` for consistency.
- Sidebar now highlights active link using `Button` variant logic.
- Replaced `next-themes` with internal theme provider from `@rdx/ui`, fixing toggle behavior.
- Fixed incorrect alias path for `@rdx/ui/*` in `apps/web/tsconfig.json` to reflect actual package structure.
- Harmonized version field naming (`staticVersions` -> `versionsRaw`) to improve consistency across packages.
- Refactored `Button` component to accept `active` as a variant prop, avoiding DOM leakage when rendered via `Slot`.
- Refactored versioning logic to be data-driven, removing hardcoded assumptions and improving maintainability.
- Promoted `generate-versions.ts` to workspace-level script, now exposed via `npm exec rdx-generate-versions`.
- Modularized versioning system into dedicated package `@rdx/rdx-versioning`, enabling reuse across app and CLI.
- Refactored `DropdownVersion` component to use centralized `getParsedVersions()` helper.
- Removed redundant logic for parsing and categorizing versions inside the component.
- Simplified `VersionProvider` by using `getParsedVersions()` to determine default version.
- Replaced direct access to `versions.json` with helper abstraction.
- Removed unnecessary normalization logic (`replace('version-','')`) across components.
- Updated localStorage key from `mdxRenderDocs-selectedVersion` to `rdx-version` for consistency.

## 2.1.0 (2025-09-10)

- Refactored `main.tsx` to use inline types instead of interface
- Added import alias for type definitions
- Hid Sidebar on mobile view
- Update REAME content from web app
- Minor fixes and adjustments
- Rename all names to de new name project -> `RDX`
- Some fixes
- Add external GitHub link to version 1.1.1 dropdown menu with icons and safe usage
- Throw error when `.mdx` file is placed outside category folder
- Extract `DocLink` and DocCategory to shared types package
- Move `docs-indexer` into standalone package
- Move `mdx-loader` into standalone package

## 2.0.0 (2025-09-07)

- Cleaned up legacy naming, paths, and internal references to reflect new identity.
- Converted from standalone app to monorepo structure using Turborepo.
- Rebranded project as **RDX**, formalizing its role as a documentation tool.
- Project migrated from personal repo [mdxRenderDocs](https://github.com/duhnunes/mdxRenderDocs) to official RDX organization.
