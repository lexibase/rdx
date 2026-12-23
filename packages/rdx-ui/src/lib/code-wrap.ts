import { useCallback, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

/** Shared with CodeWrapScript, which applies the choice before first paint. */
export const codeWrapStorageKey = 'rdx-code-wrap'
export const codeWrapAttribute = 'data-rdx-code-wrap'

const listeners = new Set<() => void>()
// Keeps the choice for this page when the browser blocks storage.
let memory: string | null = null

function stored() {
  try {
    return localStorage.getItem(codeWrapStorageKey) ?? memory
  } catch {
    return memory
  }
}

function apply() {
  const value = stored()
  if (value === 'on' || value === 'off')
    document.documentElement.setAttribute(codeWrapAttribute, value)
  else document.documentElement.removeAttribute(codeWrapAttribute)
  for (const listener of listeners) listener()
}

function onStorage(event: StorageEvent) {
  // A null key means the whole storage was cleared.
  if (event.key !== null && event.key !== codeWrapStorageKey) return
  memory = event.newValue
  apply()
}

function subscribe(listener: () => void) {
  if (!listeners.size) window.addEventListener('storage', onStorage)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (!listeners.size) window.removeEventListener('storage', onStorage)
  }
}

function scroller(element: Element) {
  for (
    let parent = element.parentElement;
    parent;
    parent = parent.parentElement
  )
    if (
      /auto|scroll/.test(getComputedStyle(parent).overflowY) &&
      parent.scrollHeight > parent.clientHeight
    )
      return parent
  return document.scrollingElement ?? document.documentElement
}

/**
 * Blocks above the control change height too. Hold the control where the
 * reader pressed it, including while mobile previews measure themselves again.
 */
function keepInPlace(control: HTMLElement, update: () => void) {
  const container = scroller(control) as HTMLElement
  const top = control.getBoundingClientRect().top
  const anchor = container.style.overflowAnchor
  // The browser's own scroll anchoring would correct the same shift twice.
  container.style.overflowAnchor = 'none'
  const correct = () => {
    const shift = control.getBoundingClientRect().top - top
    if (Math.abs(shift) >= 1)
      container.scrollBy({ top: shift, behavior: 'instant' })
  }
  let frames = 0
  let frame = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    container.style.overflowAnchor = anchor
    for (const name of ['wheel', 'touchmove', 'keydown', 'pointerdown'])
      window.removeEventListener(name, stop, true)
  }
  const follow = () => {
    correct()
    if (++frames < 12 && control.isConnected)
      frame = requestAnimationFrame(follow)
    else stop()
  }
  // The reader's own scrolling always wins.
  for (const name of ['wheel', 'touchmove', 'keydown', 'pointerdown'])
    window.addEventListener(name, stop, { capture: true, passive: true })
  flushSync(update)
  follow()
}

/** One wrapping choice for every code block and diagram source. */
export function useCodeWrap(defaultWrap = false) {
  const choice = useSyncExternalStore(subscribe, stored, () => null)
  const wrap = choice === 'on' || (choice !== 'off' && defaultWrap)
  const toggle = useCallback(
    (control: HTMLElement) =>
      keepInPlace(control, () => {
        memory = wrap ? 'off' : 'on'
        try {
          localStorage.setItem(codeWrapStorageKey, memory)
        } catch {
          // The choice still applies to the current page.
        }
        apply()
      }),
    [wrap]
  )
  return [wrap, toggle] as const
}
