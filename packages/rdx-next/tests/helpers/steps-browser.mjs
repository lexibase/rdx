import assert from 'node:assert/strict'

/**
 * Steps fills the content width, takes the height of the current step and
 * moves between steps with the arrow buttons beside the progress bars. The
 * header sticks while a long step scrolls by.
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
        status: card.querySelector('[data-slot="card-header"] [role="status"]')
          .textContent,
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
      .querySelector(
        '[data-slot="steps"] [data-slot="card-header"] [role="status"]'
      )
      ?.textContent.startsWith('Step 2')
  )
  const second = await measure()
  assert.equal(second.viewport, second.active, 'The tall step sets the height')
  assert.ok(second.viewport > first.viewport * 3, 'The height follows the step')

  // Scroll halfway through the tall step: the header stays in view below the
  // scroller's top fade, and moving on brings back the card's top.
  const scrolled = await steps.evaluate((card) => {
    let scroller = card.parentElement
    while (
      scroller &&
      !(
        /(auto|scroll)/.test(getComputedStyle(scroller).overflowY) &&
        scroller.scrollHeight > scroller.clientHeight
      )
    )
      scroller = scroller.parentElement
    scroller ??= document.scrollingElement
    const origin =
      scroller === document.scrollingElement
        ? 0
        : scroller.getBoundingClientRect().top
    scroller.scrollTo({
      top: scroller.scrollTop + card.getBoundingClientRect().top - origin + 600,
      behavior: 'instant',
    })
    const header = card.querySelector('[data-slot="card-header"]')
    return {
      origin,
      card: card.getBoundingClientRect().top,
      header: header.getBoundingClientRect().top,
    }
  })
  assert.ok(scrolled.card < scrolled.origin, 'The card top scrolled away')
  assert.equal(
    Math.round(scrolled.header - scrolled.origin),
    24,
    'The header sticks below the top fade'
  )
  await previous.click()
  await page.waitForFunction(() =>
    document
      .querySelector(
        '[data-slot="steps"] [data-slot="card-header"] [role="status"]'
      )
      ?.textContent.startsWith('Step 1')
  )
  const returned = await steps.evaluate(
    (card) => card.getBoundingClientRect().top
  )
  assert.ok(
    returned >= scrolled.origin,
    'Changing steps brings the card top back'
  )
  await next.click()
  await page.waitForFunction(() =>
    document
      .querySelector(
        '[data-slot="steps"] [data-slot="card-header"] [role="status"]'
      )
      ?.textContent.startsWith('Step 2')
  )

  await previous.click()
  await page.waitForFunction(() =>
    document
      .querySelector(
        '[data-slot="steps"] [data-slot="card-header"] [role="status"]'
      )
      ?.textContent.startsWith('Step 1')
  )
  const back = await measure()
  assert.equal(back.viewport, first.viewport, 'A short step shrinks the card')

  // Arrow keys move between steps from anywhere in the card, but a focused
  // code block keeps them for its own scrolling.
  const status = steps.locator('[data-slot="card-header"] [role="status"]')
  await steps.locator('[data-slot="step-panel"]:not([inert])').focus()
  await page.keyboard.press('ArrowLeft')
  assert.match(
    await status.textContent(),
    /^Step 1/,
    'No step before the first'
  )
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() =>
    document
      .querySelector(
        '[data-slot="steps"] [data-slot="card-header"] [role="status"]'
      )
      ?.textContent.startsWith('Step 2')
  )
  assert.equal(
    await page.evaluate(() => document.activeElement?.dataset.slot),
    'step-panel',
    'Focus follows the new step, so the keys keep working'
  )
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(() =>
    document
      .querySelector(
        '[data-slot="steps"] [data-slot="card-header"] [role="status"]'
      )
      ?.textContent.startsWith('Step 1')
  )
  await steps
    .locator('[data-slot="step-panel"]:not([inert]) pre')
    .first()
    .focus()
  await page.keyboard.press('ArrowRight')
  assert.match(
    await status.textContent(),
    /^Step 1/,
    'A focused code block keeps the arrow keys'
  )
  await page.emulateMedia({ reducedMotion: null })
}

export const stepsListPage = `---
title: Steps list
---

::::steps{list}

### Install

Add the package.

\`\`\`sh
${'a-long-command-that-does-not-fit '.repeat(12)}
\`\`\`

### A longer title that needs more than one line on a small screen

:::steps{list}

### Inner step

Nested lists count on their own.

:::

### Verify

${'Read the result.\n\n'.repeat(40)}
::::
`

/** Steps lists show every step, numbered and joined, with page sections. */
export async function verifyStepsList(page, base, route) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(`${base}${route}`)
    await page.locator('[data-slot="steps-list"]').first().waitFor()
    const result = await page.evaluate(() => {
      const list = document.querySelector('[data-slot="steps-list"]')
      const items = [...list.children]
      const column = list.parentElement.getBoundingClientRect()
      return {
        titles: items.map((item) => item.querySelector('h3').id),
        overflow:
          list.getBoundingClientRect().right - column.right > 1 ||
          items.some((item) => item.scrollWidth > item.clientWidth + 1),
        layout: items.map((item, index) => {
          const circle = item.firstElementChild.getBoundingClientRect()
          const title = item.querySelector('h3').getBoundingClientRect()
          const line = getComputedStyle(item, '::after')
          return {
            beside: circle.right < title.left,
            aligned: Math.abs(circle.top - title.top) <= 1,
            connected: line.content !== 'none' && parseFloat(line.height) > 8,
            last: index === items.length - 1,
          }
        }),
      }
    })
    assert.deepEqual(
      result.titles,
      [
        'install',
        'a-longer-title-that-needs-more-than-one-line-on-a-small-screen',
        'verify',
      ],
      `${width}px`
    )
    assert.equal(result.overflow, false, `${width}px: no horizontal overflow`)
    for (const { beside, aligned, connected, last } of result.layout)
      assert.deepEqual(
        { beside, aligned, connected },
        { beside: true, aligned: true, connected: !last },
        `${width}px`
      )
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${base}${route}`)
  await page.locator('[data-rdx-toc] a[href="#verify"]').click()
  await page.waitForURL('**#verify')
}
