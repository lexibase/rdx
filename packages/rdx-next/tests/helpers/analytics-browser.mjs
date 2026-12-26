import assert from 'node:assert/strict'

/** Counts page views the way hosted trackers do: on load and on pushState. */
export const analyticsScript = `
const { websiteId } = document.currentScript.dataset
window.statsViews = [websiteId + location.pathname]
const push = history.pushState
history.pushState = function (...args) {
  push.apply(this, args)
  window.statsViews.push(websiteId + location.pathname)
}
`

async function followSidebar(page) {
  const link = page.locator('[data-rdx-sidebar] nav a:not([aria-current])')
  const href = await link.first().getAttribute('href')
  await link.first().click()
  await page.waitForURL(`**${href}`)
  return href
}

/** One script per page, with its attributes, that also sees page changes. */
export async function verifyAnalyticsScript(page, base) {
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const route of ['/', '/docs/init/intro']) {
    await page.goto(base + route)
    await page.waitForFunction(() => window.statsViews)
    assert.equal(await page.locator('script[src="/stats.js"]').count(), 1)
    assert.deepEqual(await page.evaluate(() => window.statsViews), [
      `atlas${route}`,
    ])
  }
  const href = await followSidebar(page)
  await page.waitForFunction(() => window.statsViews?.length > 1)
  assert.deepEqual(await page.evaluate(() => window.statsViews), [
    'atlas/docs/init/intro',
    `atlas${href}`,
  ])
  assert.equal(await page.locator('script[src="/stats.js"]').count(), 1)
}

/** The official component queues one page view per visited document. */
export async function verifyVercelAnalytics(browser, base) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  // The address exists only on Vercel; its script would empty this queue.
  await page.route('**/_vercel/insights/script.js', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: '' })
  )
  const views = () =>
    page.evaluate(() =>
      (window.vaq ?? [])
        .filter(([name]) => name === 'pageview')
        .map(([, view]) => view.path)
    )
  await page.goto(`${base}/docs/2.1.0/init/intro`)
  await page
    .locator('script[src="/_vercel/insights/script.js"]')
    .waitFor({ state: 'attached' })
  assert.deepEqual(await views(), ['/docs/2.1.0/init/intro'])
  const href = await followSidebar(page)
  await page.waitForFunction(
    () => window.vaq.filter(([name]) => name === 'pageview').length > 1
  )
  assert.deepEqual(await views(), ['/docs/2.1.0/init/intro', href])
  assert.deepEqual(errors, [])
  await page.close()
}
