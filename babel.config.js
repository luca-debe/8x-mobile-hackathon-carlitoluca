module.exports = function (api) {
  api.cache(true)
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'react' }]],
    // Reanimated 4 ships its babel transform via react-native-worklets.
    // MUST stay last in the plugin list.
    plugins: ['react-native-worklets/plugin'],
  }
}
