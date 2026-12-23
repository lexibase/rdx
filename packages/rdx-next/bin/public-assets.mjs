import {
  cp,
  lstat,
  mkdir,
  realpath,
  rm,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'

async function inspect(filePath) {
  try {
    return await lstat(filePath)
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

/**
 * Netlify's Next.js adapter copies .rdx/public as it is. With a link, it would
 * write its output into the project's public/ and publish a path outside the
 * build. NETLIFY is set on its servers and NETLIFY_LOCAL by its CLI. Development
 * keeps the link, so changes in public/ appear at once.
 */
const needsCopy = (command, env) =>
  command === 'build' && Boolean(env.NETLIFY || env.NETLIFY_LOCAL)

/**
 * Link generated Next public/ to project-owned assets, or copy them for hosts
 * that cannot follow the link. The project's files are never changed.
 */
export async function preparePublicAssets(
  projectRoot,
  runtimeDirectory,
  { command, env = process.env } = {}
) {
  const runtime = await inspect(runtimeDirectory)
  if (!runtime?.isDirectory() || runtime.isSymbolicLink())
    throw new Error(
      '.rdx/ must be a real directory, not a symbolic link or junction.'
    )

  const publicDirectory = path.join(projectRoot, 'public')
  const existing = await inspect(publicDirectory)
  if (existing && (!existing.isDirectory() || existing.isSymbolicLink()))
    throw new Error('public/ must be a real directory in the project root.')
  await mkdir(publicDirectory, { recursive: true })

  const destination = path.join(runtimeDirectory, 'public')
  // Marks .rdx/public as a copy made here, which is safe to replace.
  const copyMarker = path.join(runtimeDirectory, '.public-copy')
  if (await inspect(copyMarker)) {
    if ((await inspect(destination))?.isDirectory())
      await rm(destination, { recursive: true })
    await unlink(copyMarker)
  }
  const copy = needsCopy(command, env)
  const link = await inspect(destination)
  if (link) {
    if (!link.isSymbolicLink())
      throw new Error(
        'Cannot prepare .rdx/public: a file or directory already exists there. Move any assets to the project public/ directory, then remove the conflicting .rdx/public entry and retry. RDX has not removed it.'
      )
    let target
    try {
      target = await realpath(destination)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    if (!copy && target === (await realpath(publicDirectory))) return
    // Only unlink the internal pointer, never its old target or the user's files.
    await unlink(destination)
  }

  if (copy) {
    await writeFile(copyMarker, '')
    await cp(publicDirectory, destination, {
      recursive: true,
      dereference: true,
    })
    return
  }

  const target = process.platform === 'win32' ? publicDirectory : '../public'
  try {
    await symlink(
      target,
      destination,
      process.platform === 'win32' ? 'junction' : 'dir'
    )
  } catch (error) {
    throw new Error(
      `Could not link .rdx/public to public/: ${error.message}. Use a filesystem that supports directory links (junctions on Windows); your public files have not been removed.`,
      { cause: error }
    )
  }
}
