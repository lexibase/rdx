import assert from 'node:assert/strict'

/**
 * Steps fills the content width, takes the height of the current step and
 * moves between steps with the arrow buttons beside the progress bars.
 */
export async function verifySteps(page, base, route) {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${base}${route}`)
  const steps = page.locator('[data-slot="steps"]')
  await steps.scrollIntoViewIfNeeded()
  const measure = () =>
    steps.evaluate((card) => {
      const viewport = card.querySelector('[data-slot="card-content"] > div')
      const active = card.querySelector('[data-slot="step-panel"]:not([inert])')
      return {
        width: card.getBoundingClientRect().width,
        column: card.parentElement.getBoundingClientRect().width,
        viewport: Math.round(viewport.getBoundingClientRect().height),
        active: Math.round(active.getBoundingClientRect().height),
        status: card.querySelector('[role="status"]').textContent,
      }
    })

  const first = await measure()
  assert.equal(first.width, first.column, 'Steps uses the content width')
  assert.equal(first.viewport, first.active, 'The first step sets the height')

  const previous = steps.getByRole('button', { name: 'Previous' })
  const next = steps.getByRole('button', { name: 'Next' })
  await assert.rejects(previous.click({ timeout: 500 }))
  const header = await steps.locator('[data-slot="card-header"]').boundingBox()
  const button = await next.boundingBox()
  assert.ok(
    button.y + button.height <= header.y + header.height,
    'The arrow buttons sit in the header'
  )

  await next.click()
  await page.waitForFunction(() =>
    document
      .querySelector('[data-slot="steps"] [role="status"]')
      ?.textContent.startsWith('Step 2')
  )
  const second = await measure()
  assert.equal(second.viewport, second.active, 'The tall step sets the height')
  assert.ok(second.viewport > first.viewport * 3, 'The height follows the step')

  await previous.click()
  await page.waitForFunction(() =>
    document
      .querySelector('[data-slot="steps"] [role="status"]')
      ?.textContent.startsWith('Step 1')
  )
  const back = await measure()
  assert.equal(back.viewport, first.viewport, 'A short step shrinks the card')
  await page.emulateMedia({ reducedMotion: null })
}
