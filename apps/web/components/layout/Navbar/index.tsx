import { withBasePath } from '@lexibase/rdx-core'
import { BrandLogo } from '@lexibase/rdx-ui/components/brand-logo'
import { Navbar as SharedNavbar } from '@lexibase/rdx-ui/components/navbar'

import { DropdownVersion } from '@/components/Dropdown'
import config, { basePath } from '@/rdx.config'

import { NavbarLinks, NavbarTemplatesLink } from './links'
import { NavbarSearch } from './search'

export function Navbar() {
  const logo = config.navbar?.logo
  return (
    <SharedNavbar
      lang={config.site.lang}
      title={config.navbar?.title ?? ''}
      search={
        config.docs?.search !== false ? (
          <NavbarSearch indexBase={withBasePath('/rdx-search', basePath)} />
        ) : undefined
      }
      siteTitle={config.site.name}
      logo={
        <BrandLogo
          source={
            typeof logo === 'string' ? withBasePath(logo, basePath) : logo
          }
          className="size-5"
        />
      }
      leadingLinks={<NavbarTemplatesLink />}
      versionMenu={<DropdownVersion />}
      docsLink={<NavbarLinks />}
      changelogHref="/changelog"
      github={config.navbar?.github}
      themeToggle={config.navbar?.themeToggle}
    />
  )
}
