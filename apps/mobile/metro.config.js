const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// 避免 monorepo 自引用、以及本地 export 检查目录被 Metro 扫描拖慢
config.resolver.blockList = [
  ...(Array.isArray(config.resolver.blockList)
    ? config.resolver.blockList
    : config.resolver.blockList
      ? [config.resolver.blockList]
      : []),
  /node_modules[/\\]rn-node-home-app[/\\].*/,
  /[\\/]\.expo-web-check\d*[\\/].*/,
  /[\\/]\.expo-android-check[\\/].*/,
  /[\\/]\.expo-bundle-check[\\/].*/,
  /[\\/]dist-web-check[\\/].*/
];

module.exports = config;
