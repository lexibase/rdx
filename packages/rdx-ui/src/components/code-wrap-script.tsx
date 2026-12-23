/**
 * Apply the reader's saved line wrapping before the first paint, so code
 * blocks do not change height once the page becomes interactive. Render it at
 * the start of <body>; `lib/code-wrap.ts` owns the choice afterwards.
 */
export function CodeWrapScript() {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `try{var w=localStorage.getItem('rdx-code-wrap');if(w==='on'||w==='off')document.documentElement.setAttribute('data-rdx-code-wrap',w)}catch(e){}`,
      }}
    />
  )
}
