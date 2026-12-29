const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const config = getDefaultConfig(__dirname);
// the filtering, date and icon code is the website's own, so both always agree
config.watchFolders = [path.join(root, "site/src/lib"), path.join(root, "src")];
// and its libraries come from the app, never from the website's folder
const theirs = path.join(root, "node_modules").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
config.resolver.blockList = [config.resolver.blockList, new RegExp(`^${theirs}/.*`)].flat();
config.resolver.nodeModulesPaths = [path.join(__dirname, "node_modules")];

// in a browser, what only a phone has is stood in for
const PHONE = new Set(["expo-sqlite/kv-store", "expo-secure-store", "expo-notifications", "expo-background-task", "expo-task-manager", "expo-web-browser", "expo-haptics", "react-native-webview"]);
config.resolver.resolveRequest = (context, name, platform) =>
  platform === "web" && PHONE.has(name) ? { type: "sourceFile", filePath: path.join(__dirname, "web/phone.tsx") } : context.resolveRequest(context, name, platform);

module.exports = config;
