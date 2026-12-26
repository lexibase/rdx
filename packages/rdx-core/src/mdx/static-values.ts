type Expression = {
  type: string
  value?: unknown
  regex?: unknown
  operator?: string
  argument?: Expression
  elements?: (Expression | null)[]
  properties?: {
    type: string
    kind?: string
    method?: boolean
    shorthand?: boolean
    computed?: boolean
    key: { type: string; name?: string; value?: unknown }
    value: Expression
  }[]
  expressions?: Expression[]
  quasis?: { value: { cooked?: string | null } }[]
}
type Estree = { body?: { type: string; expression?: Expression }[] }
type AttributeValue = {
  type?: string
  value?: string
  data?: { estree?: Estree | null }
}
export type MdxAttribute = {
  type: string
  name?: string
  value?: AttributeValue | string | null
}
type Point = { line: number; column: number }
type Node = {
  type: string
  name?: string | null
  value?: string
  children?: Node[]
  attributes?: MdxAttribute[] | unknown
  position?: { start: Point }
  data?: { estree?: Estree | null; rdxStaticValues?: MdxAttribute[] }
}

const isJsx = (node: Node) =>
  node.type === 'mdxJsxFlowElement' || node.type === 'mdxJsxTextElement'
const isExpression = (node: Node) =>
  node.type === 'mdxFlowExpression' || node.type === 'mdxTextExpression'

/** Literals, lists and objects of literals: data, never code that runs. */
function isStatic(node: Expression | null | undefined): boolean {
  switch (node?.type) {
    case 'Literal':
      return !node.regex && typeof node.value !== 'bigint'
    case 'UnaryExpression':
      return (
        node.operator === '-' &&
        node.argument?.type === 'Literal' &&
        typeof node.argument.value === 'number'
      )
    case 'TemplateLiteral':
      return !node.expressions?.length
    case 'ArrayExpression':
      return !!node.elements?.every(isStatic)
    case 'ObjectExpression':
      return !!node.properties?.every(
        ({ type, kind, method, shorthand, computed, key, value }) =>
          type === 'Property' &&
          kind === 'init' &&
          !method &&
          !shorthand &&
          !computed &&
          !['__proto__', 'dangerouslySetInnerHTML'].includes(
            String(key.name ?? key.value)
          ) &&
          isStatic(value)
      )
  }
  return false
}

function expression(estree: Estree | null | undefined) {
  const statement = estree?.body?.length === 1 ? estree.body[0] : undefined
  return statement?.type === 'ExpressionStatement'
    ? statement.expression
    : undefined
}

function literalText(node: Expression | undefined) {
  if (node?.type === 'TemplateLiteral' && !node.expressions?.length)
    return node.quasis?.[0]?.value.cooked ?? undefined
  if (node?.type === 'Literal' && typeof node.value === 'string')
    return node.value
}

/** An attribute such as `items={['a', 'b']}`, which reaches the component. */
export function isStaticAttribute(attribute: MdxAttribute) {
  return (
    attribute.type === 'mdxJsxAttribute' &&
    typeof attribute.value === 'object' &&
    attribute.value?.type === 'mdxJsxAttributeValueExpression' &&
    // Raw HTML would let page data bypass the JavaScript restriction.
    attribute.name !== 'dangerouslySetInnerHTML' &&
    isStatic(expression(attribute.value.data?.estree))
  )
}

/**
 * Keep the simple values written in MDX pages. RDX never runs JavaScript from a
 * page, so `remarkBlockJavaScript` removes every `{...}`: text becomes plain text here,
 * and other literals wait on the node for `rehypeStaticValues` to restore them.
 */
export function remarkStaticValues() {
  return (tree: unknown) => {
    function visit(node: Node) {
      if (isJsx(node) && Array.isArray(node.attributes)) {
        const kept: MdxAttribute[] = []
        for (const attribute of node.attributes as MdxAttribute[]) {
          if (!isStaticAttribute(attribute)) continue
          const text = literalText(
            expression((attribute.value as AttributeValue).data?.estree)
          )
          // A plain string also gets link resolution and checks.
          if (text !== undefined) attribute.value = text
          else kept.push(attribute)
        }
        if (kept.length) node.data = { ...node.data, rdxStaticValues: kept }
      }
      node.children = node.children?.map((child) => {
        if (!isExpression(child)) return child
        const value = expression(child.data?.estree)
        const text =
          value?.type === 'Literal' && typeof value.value === 'number'
            ? String(value.value)
            : literalText(value)
        return text === undefined
          ? child
          : { type: 'text', value: text, position: child.position }
      })
      node.children?.forEach(visit)
    }
    visit(tree as Node)
  }
}

/**
 * Remove all the code of a page: imports, exports, `{...}` and props that are
 * not plain text. It must be the last remark plugin, so that no other one can
 * add code after it. `rehypeStaticValues` restores the validated literals.
 */
export function remarkBlockJavaScript() {
  return (tree: unknown) => {
    function visit(node: Node) {
      if (isJsx(node) && Array.isArray(node.attributes))
        node.attributes = (node.attributes as MdxAttribute[]).filter(
          ({ type, value }) =>
            type === 'mdxJsxAttribute' && (!value || typeof value === 'string')
        )
      node.children = node.children?.filter(
        (child) => child.type !== 'mdxjsEsm' && !isExpression(child)
      )
      node.children?.forEach(visit)
    }
    visit(tree as Node)
  }
}

/** Restore the literals validated by `remarkStaticValues`. */
export function rehypeStaticValues() {
  return (tree: unknown) => {
    function visit(node: Node) {
      const kept = node.data?.rdxStaticValues
      if (kept && Array.isArray(node.attributes)) {
        const present = new Set(node.attributes)
        node.attributes.push(...kept.filter((entry) => !present.has(entry)))
      }
      node.children?.forEach(visit)
    }
    visit(tree as Node)
  }
}

export type MdxIssue = {
  kind: 'component' | 'code'
  /** Component name, when `kind` is `component`. */
  name?: string
  message: string
  position?: { start: Point }
}

/** Whether MDX resolves this JSX name to a component instead of an HTML tag. */
const isComponentName = (name: string) =>
  /^[\p{ID_Start}$_][\p{ID_Continue}$.]*$/u.test(name) &&
  (name.includes('.') || !/^[a-z]/.test(name))

/** Components a page cannot use and code RDX leaves out of the page. */
export function findMdxIssues(
  tree: unknown,
  components?: ReadonlySet<string>
): MdxIssue[] {
  const issues: MdxIssue[] = []
  function code(what: string, position?: { start: Point }) {
    issues.push({
      kind: 'code',
      message: `${what} Pages do not run JavaScript.`,
      position,
    })
  }
  function visit(node: Node) {
    if (node.type === 'mdxjsEsm')
      code(
        'import and export are ignored in pages. Export components from components/mdx.tsx and use them without an import.',
        node.position
      )
    // A comment has no expression, so nothing is lost.
    else if (isExpression(node) && node.data?.estree?.body?.length)
      code(
        `{${(node.value ?? '').trim()}} is left out of the page. Write the text directly.`,
        node.position
      )
    if (isJsx(node) && node.name) {
      const root = node.name.split('.')[0]!
      if (components && isComponentName(node.name) && !components.has(root))
        issues.push({
          kind: 'component',
          name: root,
          message: `<${node.name}> is not an RDX component, and components/mdx.tsx does not export ${root}.`,
          position: node.position,
        })
      for (const attribute of (node.attributes ?? []) as MdxAttribute[]) {
        if (attribute.type === 'mdxJsxExpressionAttribute')
          code(
            `{...} is left out of <${node.name}>. Write each prop.`,
            node.position
          )
        else if (
          attribute.value &&
          typeof attribute.value === 'object' &&
          !isStaticAttribute(attribute)
        )
          code(
            attribute.name === 'dangerouslySetInnerHTML'
              ? `${attribute.name} is left out of <${node.name}>. Create a component for this content.`
              : `${attribute.name} is left out of <${node.name}>. Use text, a number, true or false, or a list or object of these.`,
            node.position
          )
      }
    }
    node.children?.forEach(visit)
  }
  visit(tree as Node)
  return issues
}
