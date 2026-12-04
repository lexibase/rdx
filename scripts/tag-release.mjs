import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Keep in step with `metadata.metadataBase` in apps/web/rdx.config.ts.
export const siteUrl = 'https://rdx-tool.vercel.app'
const stable = /^\d+\.\d+\.\d+$/
const manifestFile = 'release-manifest.json'

const run = (command, args, options = {}) =>
  execFileSync(command, args, { encoding: 'utf8', ...options }).trim()

export function compareVersions(a, b) {
  const left = a.split('.').map(Number)
  const right = b.split('.').map(Number)
  for (let index = 0; index < 3; index++)
    if (left[index] !== right[index]) return left[index] - right[index]
  return 0
}

/**
 * Every version recorded in the release manifest's history, with the commit
 * that first prepared it. That commit is what the publish workflow packed, even
 * when later commits reach main before the release is published.
 */
export function releaseCommits(git) {
  const commits = git(['log', '--reverse', '--format=%H', '--', manifestFile])
    .split('\n')
    .filter(Boolean)
  const releases = new Map()
  for (const sha of commits) {
    let manifest
    try {
      manifest = JSON.parse(git(['show', `${sha}:${manifestFile}`]))
    } catch {
      continue // The commit removed or broke the manifest.
    }
    if (!stable.test(manifest.version ?? '')) continue
    if (!releases.has(manifest.version))
      releases.set(manifest.version, { sha, packages: manifest.packages })
  }
  return releases
}

/** The title and the paragraphs before the first section of a release note. */
export function noteIntro(source) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(source)
  assert.ok(match, 'Release notes start with frontmatter')
  const title = /^title:\s*(.+)$/m.exec(match[1])?.[1].trim()
  const intro = match[2].split(/^## /m)[0].trim()
  return {
    title: title?.replace(/^(['"])(.*)\1$/, '$2'),
    intro: absoluteLinks(intro),
  }
}

/** The technical notes recorded for a version in the root CHANGELOG.md. */
export function changelogSection(source, version) {
  const lines = source.split(/\r?\n/)
  const start = lines.findIndex(
    (line) => line === `## ${version}` || line.startsWith(`## ${version} `)
  )
  if (start === -1) return ''
  const end = lines.findIndex(
    (line, index) => index > start && line.startsWith('## ')
  )
  return lines
    .slice(start + 1, end === -1 ? undefined : end)
    .join('\n')
    .trim()
}

function absoluteLinks(markdown) {
  return markdown.replace(/\]\(\//g, `](${siteUrl}/`)
}

/**
 * GitHub renders every line break in a release body, so join the lines that
 * the 80-column notes wrap. List items, headings, tables and code stay apart.
 * RDX callouts (`> [!WARNING] Title`) become GitHub alerts with a bold title.
 */
export function unwrap(markdown) {
  return markdown
    .split(/\n{2,}/)
    .map((block) => {
      if (block.includes('```')) return block
      const lines = block.split('\n')
      if (lines.every((line) => line.startsWith('>'))) {
        const inner = lines.map((line) => line.replace(/^>[ \t]?/, ''))
        const alert = /^(\[![A-Z]+\])[ \t]*(.*)$/.exec(inner[0])
        const head = alert
          ? [alert[1], ...(alert[2] ? [`**${alert[2]}**`] : [])]
          : []
        const rest = alert ? inner.slice(1) : inner
        const text = rest.length ? unwrap(rest.join('\n')).split('\n') : []
        return [...head, ...text]
          .map((line) => (line ? `> ${line}` : '>'))
          .join('\n')
      }
      return block.replace(/\n(?![ \t]*(?:[-*+] |\d+\. |#|\|))[ \t]*/g, ' ')
    })
    .join('\n\n')
}

export function releaseTitle(version, note) {
  return note?.title ? `RDX ${version} — ${note.title}` : `RDX ${version}`
}

export function releaseBody({ version, packages, note, changelog }) {
  const parts = []
  if (note) {
    if (note.intro) parts.push(unwrap(note.intro))
    parts.push(`Read the full release note: ${siteUrl}/changelog#v${version}`)
  } else if (changelog) {
    parts.push(unwrap(absoluteLinks(changelog)))
  }
  const rows = Object.entries(packages)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([name, packageVersion]) =>
        `| [\`${name}\`](https://www.npmjs.com/package/${name}/v/${packageVersion}) | ${packageVersion} |`
    )
  parts.push(
    ['## Packages', '', '| Package | Version |', '| --- | --- |', ...rows].join(
      '\n'
    )
  )
  return `${parts.join('\n\n')}\n`
}

export async function publishedVersions(name = '@lexibase/rdx') {
  const response = await fetch(
    `https://registry.npmjs.org/${name.replace('/', '%2F')}`
  )
  assert.ok(response.ok, `npm registry answered ${response.status}`)
  return Object.keys((await response.json()).versions)
}

async function readNote(root, version) {
  for (const extension of ['md', 'mdx']) {
    try {
      return noteIntro(
        await readFile(
          path.join(root, 'apps/web/changelog', `${version}.${extension}`),
          'utf8'
        )
      )
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  return undefined
}

/** Versions to tag: one release, or every published one with `--all`. */
export function selectReleases(releases, published, requested) {
  const versions = [...releases.keys()]
    .filter((version) => published.includes(version))
    .sort(compareVersions)
  const newest = versions.at(-1)
  const selected = requested === 'all' ? versions : [requested]
  for (const version of selected) {
    assert.match(version, stable, 'Provide a stable RDX version')
    assert.ok(releases.has(version), `${version} is not in ${manifestFile}`)
    assert.ok(published.includes(version), `${version} is not on npm`)
  }
  return selected.map((version) => ({
    version,
    ...releases.get(version),
    latest: version === newest,
  }))
}

export async function tagReleases(
  root,
  requested,
  { dryRun = false, log = console.log } = {}
) {
  const git = (args) => run('git', args, { cwd: root })
  const gh = (args) => run('gh', args, { cwd: root })
  const published = await publishedVersions()
  const changelog = await readFile(path.join(root, 'CHANGELOG.md'), 'utf8')
  const selected = selectReleases(releaseCommits(git), published, requested)
  const existing = new Set(
    gh([
      'release',
      'list',
      '--limit',
      '1000',
      '--json',
      'tagName',
      '-q',
      '.[].tagName',
    ])
      .split('\n')
      .filter(Boolean)
  )
  const remoteTags = new Map(
    git(['ls-remote', '--tags', 'origin', 'refs/tags/v*'])
      .split('\n')
      .filter(Boolean)
      .map((line) => line.split('\t'))
      .map(([sha, ref]) => [ref.replace('refs/tags/', ''), sha])
  )
  const temp = await mkdtemp(path.join(os.tmpdir(), 'rdx-release-'))
  try {
    for (const release of selected) {
      const tag = `v${release.version}`
      const tagged = remoteTags.get(tag)
      assert.ok(
        !tagged || tagged === release.sha,
        `${tag} already points to ${tagged}, not to ${release.sha}`
      )
      if (existing.has(tag)) {
        log(`${tag}: release already exists`)
        continue
      }
      const note = await readNote(root, release.version)
      const notes = path.join(temp, `${tag}.md`)
      await writeFile(
        notes,
        releaseBody({
          ...release,
          note,
          changelog: changelogSection(changelog, release.version),
        })
      )
      const title = releaseTitle(release.version, note)
      log(`${tag}: ${title} at ${release.sha.slice(0, 7)}`)
      if (dryRun) continue
      gh([
        'release',
        'create',
        tag,
        '--target',
        release.sha,
        '--title',
        title,
        '--notes-file',
        notes,
        `--latest=${release.latest}`,
      ])
    }
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
  if (dryRun) log('Dry run: no tag or release was created.')
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const requested = args.includes('--all')
    ? 'all'
    : args.find((arg) => !arg.startsWith('--'))
  if (!requested) {
    console.error(
      'Usage: node scripts/tag-release.mjs <version> | --all [--dry-run]'
    )
    process.exit(1)
  }
  await tagReleases(fileURLToPath(new URL('../', import.meta.url)), requested, {
    dryRun,
  })
}
