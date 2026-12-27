import { translationSourceField } from '../content/translation-status'
import { closestMatch } from './suggestions'

type FrontmatterIssue = {
  /** Unknown fields have no effect, but may belong to another tool. */
  level: 'error' | 'warning'
  line: number
  message: string
  suggestion?: string
}

const highlights = ['important', 'new']
const text = (value: unknown) =>
  typeof value === 'string'
    ? undefined
    : 'must be text. Use quotes around a number, a date, true or false.'

/** Fields of a page and what is wrong with a value, when something is. */
const fields: Record<string, (value: unknown) => string | undefined> = {
  title: text,
  description: text,
  navTitle: text,
  order: (value) =>
    Number.isFinite(value) ? undefined : 'must be a number, without quotes.',
  highlighting: (value) =>
    highlights.includes(value as string)
      ? undefined
      : 'must be important or new.',
  [translationSourceField]: text,
  // Their paths are validated where they are resolved.
  redirectFrom: () => undefined,
  related: () => undefined,
  prerequisites: () => undefined,
}

/** Mistakes that RDX would otherwise ignore, leaving the page without a field. */
export function checkFrontmatter(
  data: unknown,
  source: string
): FrontmatterIssue[] {
  if (typeof data !== 'object' || !data || Array.isArray(data))
    return [
      {
        level: 'error',
        line: 1,
        message:
          'The text between the first two --- lines is not shown. Write fields there, such as "title: Installation", or remove the lines.',
      },
    ]
  const lines = source.split(/\r?\n/)
  const lineOf = (field: string) =>
    lines.findIndex((line) =>
      [`${field}:`, `"${field}":`, `'${field}':`].some((start) =>
        line.trimStart().startsWith(start)
      )
    ) + 1 || 1
  return Object.entries(data).flatMap(([field, value]): FrontmatterIssue[] => {
    const line = lineOf(field)
    if (field === 'link_position')
      return [
        {
          level: 'error',
          line,
          message:
            'order' in data
              ? 'link_position was removed in RDX 8. Delete it: the page already has order.'
              : 'link_position was removed in RDX 8. Rename it to order and keep the number.',
        },
      ]
    if (!Object.hasOwn(fields, field)) {
      const suggestion =
        closestMatch(field, Object.keys(fields), (name) => name) ??
        (field.length > 3
          ? Object.keys(fields).find((name) => name.startsWith(field))
          : undefined)
      return [
        {
          level: 'warning',
          line,
          message: `"${field}" is not a field of RDX pages and has no effect.`,
          ...(suggestion ? { suggestion } : {}),
        },
      ]
    }
    // A field without a value is the same as no field.
    const problem = value === null ? undefined : fields[field]!(value)
    if (!problem) return []
    const suggestion =
      field === 'highlighting' && typeof value === 'string'
        ? closestMatch(value, highlights, (name) => name)
        : undefined
    return [
      {
        level: 'error',
        line,
        message: `${field} ${problem}`,
        ...(suggestion ? { suggestion } : {}),
      },
    ]
  })
}
