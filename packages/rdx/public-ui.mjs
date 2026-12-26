/**
 * UI modules a project can import from `@lexibase/rdx/ui/`. The rest of
 * `@lexibase/rdx-ui` draws the site and can change in any release.
 *
 * Adding a module is a minor. Removing or renaming one, or an export, is a
 * major. Keep `04-features/react-components.mdx` in step with this list.
 * `true` shares every export of the module; a list shares only those.
 */
export const publicUi = {
  components: {
    accordion: true,
    badge: true,
    button: true,
    'button-group': true,
    callout: true,
    card: true,
    'code-block': true,
    dialog: true,
    'dropdown-menu': true,
    'github-icon': true,
    home: true,
    kbd: true,
    popover: true,
    separator: true,
    sheet: true,
    steps: true,
    'steps-list': true,
    table: true,
    tabs: true,
    tooltip: true,
  },
  lib: { utils: ['cn'] },
  providers: { 'locale-provider': ['useLanguage'] },
}
