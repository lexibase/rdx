import assert from 'node:assert/strict'

export const projectComponentsPage = `---
title: Project components
---

<Counter start={3} labels={['Clicks']}>

Written **inside** the component

</Counter>
`

/** The imported `edition` marks which copy rendered the page. */
export function counter(color) {
  return `'use client'
import { useState, type ReactNode } from 'react'
import { edition } from '../lib/edition'
import './counter.css'

export function Counter({ start, labels, children }: { start: number, labels: string[], children?: ReactNode }) {
  const [count, setCount] = useState(start)
  return <section data-project-component={edition} className="counter-frame text-[${color}]"><button onClick={() => setCount(count + 1)}>{labels[0]}: {count}</button>{children}</section>
}
`
}

/** Interactive components work live, and each edition keeps its own copy. */
export async function verifyProjectComponents(page, base) {
  for (const [route, edition, color, border] of [
    ['/docs/init/project-components', 'live', 'rgb(0, 0, 255)', '4px'],
    [
      '/docs/2.1.0/init/project-components',
      'published',
      'rgb(255, 0, 0)',
      '2px',
    ],
    [
      '/docs/1.0.0/init/project-components',
      'published',
      'rgb(255, 0, 0)',
      '2px',
    ],
  ]) {
    await page.goto(`${base}${route}`)
    const component = page.locator('[data-project-component]')
    assert.equal(
      await component.getAttribute('data-project-component'),
      edition,
      route
    )
    const button = component.getByRole('button')
    assert.equal(await button.innerText(), 'Clicks: 3')
    await button.click()
    await button.filter({ hasText: 'Clicks: 4' }).waitFor()
    assert.equal(await component.locator('strong').innerText(), 'inside')
    assert.deepEqual(
      await component.evaluate((element) => {
        const { color, borderTopWidth } = getComputedStyle(element)
        return [color, borderTopWidth]
      }),
      [color, border],
      `${route} uses its own Tailwind classes and CSS`
    )
  }
}
