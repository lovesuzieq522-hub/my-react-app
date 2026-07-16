const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// 避免 monorepo 里误装的自引用包导致 Metro 扫描死循环
config.resolver.blockList = [
  ...(Array.isArray(config.resolver.blockList)
    ? config.resolver.blockList
    : config.resolver.blockList
      ? [config.resolver.blockList]
      : []),
  /node_modules[/\\]rn-node-home-app[/\\].*/
];

module.exports = config;
