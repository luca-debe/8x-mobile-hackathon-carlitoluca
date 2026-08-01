const path = require('path')
const { getDefaultConfig } = require('expo/metro-config')

const projectRoot = __dirname
const workspaceRoot = path.resolve(projectRoot, '..')

const config = getDefaultConfig(projectRoot)

// The frontend/backend contract lives at the repo root in shared/, outside
// this project. Metro will not resolve or watch files above the project root
// unless told to, so both the watch list and the module path need widening.
config.watchFolders = [path.resolve(workspaceRoot, 'shared')]
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules')]
config.resolver.extraNodeModules = {
  '@shared': path.resolve(workspaceRoot, 'shared'),
}

module.exports = config
