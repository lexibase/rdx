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

/** Choosing a page keeps the reader's place in a long tree. */
export async function verifySidebarScroll(page, base, route) {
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
  if (viewport) await page.setViewportSize(viewport)
}
