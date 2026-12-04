import assert from 'node:assert/strict'

/**
 * Markdown table cells wrap like prose, so a description column fits the page
 * on desktop instead of scrolling sideways. Inline code in a cell stays whole.
 */
export async function verifyTableWrapping(page, base, route) {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${base}${route}`)
  const metrics = await page.evaluate(() => {
    const table = [...document.querySelectorAll('table')].find((element) =>
      element.querySelector('th')?.textContent.includes('Setting')
    )
    const region = table.closest('[data-slot="mdx-table-scroll"]')
    const description = table.querySelector('tbody td:last-child')
    const style = getComputedStyle(description)
    const content =
      description.getBoundingClientRect().height -
      parseFloat(style.paddingTop) -
      parseFloat(style.paddingBottom)
    return {
      table: table.scrollWidth,
      region: region.clientWidth,
      descriptionLines: Math.round(content / parseFloat(style.lineHeight)),
      codeFragments: [...table.querySelectorAll('td code')].map(
        (code) => code.getClientRects().length
      ),
    }
  })
  assert.ok(
    metrics.table <= metrics.region,
    `A prose table is ${metrics.table}px wide in a ${metrics.region}px page`
  )
  assert.ok(metrics.descriptionLines > 1, 'Long descriptions wrap')
  assert.ok(metrics.codeFragments.length > 0)
  for (const fragments of metrics.codeFragments)
    assert.equal(fragments, 1, 'Inline code in a cell stays on one line')
}
