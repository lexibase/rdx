type Engine = typeof import('../../dist/mermaid/mermaid.mjs')

let engine: Promise<Engine> | undefined
let handDrawn: Promise<void> | undefined
let queue: Promise<unknown> = Promise.resolve()
let serial = 0

function loadMermaid() {
  engine ??= import('../../dist/mermaid/mermaid.mjs').catch(
    (error: unknown) => {
      engine = undefined
      throw error
    }
  )
  return engine
}

/** The hand-drawn look is a separate plugin, loaded by the diagrams that use it. */
function loadHandDrawn({ default: mermaid, loadHandDrawn }: Engine) {
  handDrawn ??= loadHandDrawn()
    .then((plugin) => mermaid.registerPlugins([plugin]))
    .catch((error: unknown) => {
      handDrawn = undefined
      throw error
    })
  return handDrawn
}

/** Mermaid owns global configuration: serialize theme setup and rendering. */
export function renderMermaid(
  source: string,
  dark: boolean,
  active: () => boolean
): Promise<string | undefined> {
  const task = queue.then(async () => {
    if (!active()) return
    if (source.length > 50_000)
      throw new Error('Mermaid definition exceeds 50,000 characters.')
    const engine = await loadMermaid()
    if (/\bhandDrawn\b/.test(source)) await loadHandDrawn(engine)
    if (!active()) return
    const mermaid = engine.default
    const fontFamily = 'ui-sans-serif, system-ui, sans-serif'
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      suppressErrorRendering: true,
      // Plain colors: the image cannot read the page's CSS variables, and the
      // default output needs color functions that older browsers lack.
      output: { cssVariables: false },
      maxTextSize: 50_000,
      maxEdges: 500,
      theme: 'base',
      fontFamily,
      themeVariables: {
        fontSize: '14px',
        darkMode: dark,
        // Mermaid picks readable text from these colors, so they must be opaque
        // and match the code block behind the image.
        background: dark ? '#151515' : '#ffffff',
        edgeLabelBackground: dark ? '#151515' : '#ffffff',
        primaryColor: dark ? '#18181b' : '#f4f4f5',
        primaryTextColor: dark ? '#fafafa' : '#18181b',
        primaryBorderColor: dark ? '#52525b' : '#a1a1aa',
        lineColor: dark ? '#a1a1aa' : '#52525b',
        secondaryColor: dark ? '#27272a' : '#e4e4e7',
        tertiaryColor: dark ? '#18181b' : '#fafafa',
        fontFamily,
      },
      // Diagram directives cannot change the site's safety, theme or limits.
      secure: [
        ...new Set([
          'secure',
          'securityLevel',
          'startOnLoad',
          'maxTextSize',
          'maxEdges',
          'suppressErrorRendering',
          'theme',
          'flowchart',
          'themeCSS',
          'themeVariables',
          'fontFamily',
        ]),
      ],
    })
    const { svg } = await mermaid.render(`rdx-mermaid-${++serial}`, source)
    if (!active()) return
    // Mermaid's responsive width is intended for inline SVG. Give the image
    // intrinsic dimensions so preview scaling and the expanded view stay crisp.
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml')
    const element = document.documentElement
    if (element.localName !== 'svg')
      throw new Error('Mermaid returned invalid SVG.')
    const viewBox = element
      .getAttribute('viewBox')
      ?.split(/[\s,]+/)
      .map(Number)
    if (
      viewBox?.length === 4 &&
      viewBox.every(Number.isFinite) &&
      viewBox[2]! > 0 &&
      viewBox[3]! > 0
    ) {
      element.setAttribute('width', String(viewBox[2]))
      element.setAttribute('height', String(viewBox[3]))
      element.style.removeProperty('max-width')
    }
    return new XMLSerializer().serializeToString(element)
  })
  // A failed diagram must not block other diagrams on this or the next page.
  queue = task.catch(() => undefined)
  return task
}
