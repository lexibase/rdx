import assert from 'node:assert/strict'

const sidebarSelector = '[data-rdx-sidebar]'

/** Scroll the tree, follow one of its links and sample every painted frame. */
async function follow(page, { cut }) {
  const picked = await page.evaluate(
    async ({ sidebarSelector, cut }) => {
      const sidebar = document.querySelector(sidebarSelector)
      const box = sidebar.getBoundingClientRect()
      const links = [...sidebar.querySelectorAll('nav a')]
      const range = sidebar.scrollHeight - sidebar.clientHeight
      sidebar.scrollTop = Math.round(range / 2)
      const middle = box.top + box.height / 2
      const link = links.find(
        (one) =>
          one.getBoundingClientRect().top >= (cut ? box.top : middle) &&
          !one.hasAttribute('aria-current')
      )
      // Leave only the lower half of the link inside the tree.
      if (cut) {
        const rect = link.getBoundingClientRect()
        sidebar.scrollTop += rect.top - box.top + rect.height / 2
      }
      const before = sidebar.scrollTop
      const samples = []
      window.rdxSidebarSamples = samples
      const sample = () => {
        const current = document.querySelector(sidebarSelector)
        if (current) samples.push(Math.abs(current.scrollTop - before))
        requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
      const href = link.getAttribute('href')
      link.click()
      return { href, before, range }
    },
    { sidebarSelector, cut }
  )
  await page.waitForURL(`**${picked.href}`)
  await page
    .locator(`${sidebarSelector} a[aria-current="page"][href="${picked.href}"]`)
    .waitFor()
  await page.waitForTimeout(400)
  const result = await page.evaluate((sidebarSelector) => {
    const sidebar = document.querySelector(sidebarSelector)
    const box = sidebar.getBoundingClientRect()
    const rect = sidebar
      .querySelector('[aria-current="page"]')
      .getBoundingClientRect()
    return {
      moved: Math.max(...window.rdxSidebarSamples),
      visible: rect.top >= box.top && rect.bottom <= box.bottom,
      height: rect.height,
    }
  }, sidebarSelector)
  return { ...picked, ...result }
}

/**
 * Changing pages replaces the document and its contents list only. The navbar
 * and the page tree stay mounted, so they keep focus and scroll position.
 */
export async function verifyPersistentNavigation(page, base, route) {
  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 1440, height: 320 })
  await page.goto(`${base}${route}`)
  await page.locator(`${sidebarSelector} [aria-current="page"]`).waitFor()

  for (let visit = 0; visit < 2; visit++) {
    const visible = await follow(page, { cut: false })
    assert.ok(visible.range > 80, `The tree must overflow: ${visible.range}px`)
    assert.ok(visible.visible, JSON.stringify(visible))
    assert.ok(visible.moved <= 1, JSON.stringify(visible))
  }

  // A link cut by the edge only moves enough to be read in full.
  const cut = await follow(page, { cut: true })
  assert.ok(cut.visible, JSON.stringify(cut))
  assert.ok(cut.moved <= cut.height + 24, JSON.stringify(cut))
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${base}${route}`)
  await page.locator(`${sidebarSelector} [aria-current="page"]`).waitFor()
  await page.evaluate((selector) => {
    window.rdxKept = ['[data-rdx-navbar]', selector].map((one) =>
      document.querySelector(one)
    )
    window.rdxReplaced = document.querySelector('#rdx-main')
  }, sidebarSelector)
  // Across categories, from the tree and from the document's own links.
  const links = page.locator(`${sidebarSelector} nav a`)
  for (const link of [links.last(), links.first()]) {
    const href = await link.getAttribute('href')
    await link.click()
    await page.waitForURL(`**${href}`)
    await page
      .locator(`${sidebarSelector} a[aria-current="page"][href="${href}"]`)
      .waitFor()
    assert.deepEqual(
      await page.evaluate(
        (selector) => ({
          kept: ['[data-rdx-navbar]', selector].map(
            (one, index) =>
              document.querySelector(one) === window.rdxKept[index]
          ),
          replaced: document.querySelector('#rdx-main') !== window.rdxReplaced,
          focused: document.activeElement?.getAttribute('href'),
        }),
        sidebarSelector
      ),
      { kept: [true, true], replaced: true, focused: href }
    )
  }
  // The version menu, also kept, leads to the page now open.
  const open = new URL(page.url()).pathname
  await page.locator('[data-rdx-version-trigger]').click()
  await page
    .getByRole('menuitem', { name: 'Version 2.1.0' })
    .and(page.locator(`[href="${open.replace('/docs/', '/docs/2.1.0/')}"]`))
    .click()
  await page.waitForURL(`**${open.replace('/docs/', '/docs/2.1.0/')}`)
  await page
    .locator(`${sidebarSelector} a[aria-current="page"][href^="/docs/2.1.0/"]`)
    .waitFor()
  if (viewport) await page.setViewportSize(viewport)
}
