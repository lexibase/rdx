/**
 * npm hands the user's `allow-scripts` setting to the programs it runs, but
 * npm 12 rejects that inherited value in a project install. The nested npm
 * still reads the setting from the user's .npmrc.
 */
export function installEnv(env = process.env) {
  return Object.fromEntries(
    Object.entries(env).filter(
      ([name]) => !/^npm_config_allow[-_]scripts$/i.test(name)
    )
  )
}
