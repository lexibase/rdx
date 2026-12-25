import assert from 'node:assert/strict'

const line = `const value = '${'long words that wrap '.repeat(16)}'`
const block = (index, lines = 4) =>
  `## Block ${index}\n\n\`\`\`ts\n${Array(lines).fill(line).join('\n')}\n\`\`\`\n\n`
const route = '/docs/reference/wrapping'

/** Long lines above and below the block whose wrap action the test uses. */
export const codeWrapPage =
  '---\ntitle: Wrapping\n---\n' +
  [1, 2, 3, 4, 5, 6].map((index) => block(index)).join('') +
  '```ts\nconst first = 1\n\nconst second = 2\n```\n\n' +
  '```mermaid\nflowchart LR\n  A --> B\n```\n\n' +
  'Closing text.\n\n'.repeat(60)

/** One choice for every block, remembered, without moving the pressed button. */
export async function verifyCodeWrap(browser, base) {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    const label = `${viewport.width}px`
    const context = await browser.newContext({ viewport })
    try {
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(`${base}${route}`)
      const pre = page.locator('[data-rdx-code-block] pre.shiki')
      const wrapped = () =>
        pre.evaluateAll((all) => all.map((one) => one.dataset.wrap === 'true'))
      const buttons = page.getByRole('button', {
        name: 'Wrap lines',
        exact: true,
      })
      await buttons.nth(4).waitFor()
      assert.deepEqual(await wrapped(), Array(7).fill(false), label)

      // Blank lines keep a full row; the final newline does not add one.
      const rows = await pre
        .nth(6)
        .locator('.line')
        .evaluateAll((all) =>
          all.map((one) => one.getBoundingClientRect().height)
        )
      assert.equal(rows.length, 4, label)
      assert.ok(rows[0] > 10, `${label}: ${rows}`)
      assert.ok(Math.abs(rows[1] - rows[0]) <= 1, `${label}: ${rows}`)
      assert.equal(rows[3], 0, `${label}: ${rows}`)

      const button = buttons.nth(4)
      await button.evaluate((element) =>
        element.scrollIntoView({ block: 'center', behavior: 'instant' })
      )
      for (const state of [true, false, true]) {
        const result = await button.evaluate(async (element) => {
          const first = document.querySelector('[data-rdx-code-block] pre')
          const top = () => element.getBoundingClientRect().top
          const before = top()
          const height = first.getBoundingClientRect().height
          const drift = []
          element.click()
          for (let frame = 0; frame < 30; frame++) {
            drift.push(Math.abs(top() - before))
            await new Promise(requestAnimationFrame)
          }
          return {
            settled: drift.at(-1),
            immediate: drift[0],
            resized: Math.abs(first.getBoundingClientRect().height - height),
          }
        })
        assert.deepEqual(await wrapped(), Array(7).fill(state), label)
        assert.ok(result.resized > 20, `${label}: blocks above change height`)
        assert.ok(result.immediate <= 2, `${label}: ${JSON.stringify(result)}`)
        assert.ok(result.settled <= 2, `${label}: ${JSON.stringify(result)}`)
      }

      // A diagram's source view follows the same choice.
      const diagram = page.locator('[data-rdx-code-mode="mermaid"]')
      await diagram.scrollIntoViewIfNeeded()
      await diagram.getByRole('button', { name: 'Show diagram source' }).click()
      await diagram.locator('pre[data-wrap="true"]').waitFor()

      // Before scripts run, a saved choice already has the wrapped layout.
      await page.route('**/_next/static/**/*.js*', (request) => request.abort())
      await page.goto(`${base}${route}`)
      const early = await pre.first().evaluate((element) => ({
        attribute: element.dataset.wrap,
        overflow: element.scrollWidth - element.clientWidth,
        whiteSpace: getComputedStyle(element).whiteSpace,
      }))
      assert.equal(early.attribute, undefined, label)
      assert.equal(early.whiteSpace, 'pre-wrap', label)
      assert.ok(early.overflow <= 1, `${label}: ${JSON.stringify(early)}`)
      await page.unroute('**/_next/static/**/*.js*')

      // The choice survives a new visit, and turning it off is remembered too.
      await page.goto(`${base}${route}`)
      await page.locator('pre.shiki[data-wrap="true"]').first().waitFor()
      assert.deepEqual(await wrapped(), Array(7).fill(true), label)
      await buttons.first().click()
      await page.reload()
      await buttons.first().waitFor()
      assert.deepEqual(await wrapped(), Array(7).fill(false), label)
      assert.deepEqual(errors, [], label)
    } finally {
      await context.close()
    }
  }

  // Blocked storage keeps the choice working on the current page.
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => {
      const deny = () => {
        throw new DOMException('Denied', 'SecurityError')
      }
      const get = Storage.prototype.getItem
      Storage.prototype.getItem = function (key) {
        return key === 'rdx-code-wrap' ? deny() : get.call(this, key)
      }
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (key, value) {
        return key === 'rdx-code-wrap' ? deny() : set.call(this, key, value)
      }
    })
    await page.goto(`${base}${route}`)
    await page.getByRole('button', { name: 'Wrap lines' }).first().click()
    await page.locator('pre.shiki[data-wrap="true"]').nth(6).waitFor()
    assert.deepEqual(errors, [])
  } finally {
    await context.close()
  }
}
