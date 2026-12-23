/** Hosts the creator can configure. `other` writes no file. */
export const hostingChoices = [
  { value: 'vercel', title: 'Vercel' },
  { value: 'netlify', title: 'Netlify' },
  { value: 'render', title: 'Render' },
  { value: 'other', title: 'Other' },
]

const commands = {
  npm: { install: 'npm ci', build: 'npm run build', start: 'npm run start' },
  pnpm: {
    install: 'pnpm install --frozen-lockfile',
    build: 'pnpm build',
    start: 'pnpm start',
  },
  // Yarn 1 and Yarn 2+ name the frozen-lockfile option differently.
  yarn: { install: 'yarn install', build: 'yarn build', start: 'yarn start' },
}

const serviceName = (projectName) =>
  projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-$/, '')

/** The host's configuration file, or undefined when it needs none. */
export function hostingFile(hosting, { packageManager, projectName }) {
  const { install, build, start } = commands[packageManager]
  if (hosting === 'vercel')
    return {
      name: 'vercel.json',
      content: `${JSON.stringify(
        {
          $schema: 'https://openapi.vercel.sh/vercel.json',
          framework: 'nextjs',
          installCommand: install,
          buildCommand: build,
          outputDirectory: '.rdx/.next',
        },
        null,
        2
      )}\n`,
    }
  // Netlify installs dependencies itself, based on the lockfile.
  if (hosting === 'netlify')
    return {
      name: 'netlify.toml',
      content: `[build]
  command = "${build}"
  publish = ".rdx/.next"

[build.environment]
  NODE_VERSION = "24"
`,
    }
  if (hosting === 'render')
    return {
      name: 'render.yaml',
      content: `services:
  - type: web
    name: '${serviceName(projectName)}'
    runtime: node
    # Without a plan, Render selects a paid one.
    plan: free
    buildCommand: ${install} && ${build}
    startCommand: ${start}
`,
    }
}
