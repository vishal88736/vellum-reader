import type { ExpoConfig } from "expo/config";

const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8000";

const config: ExpoConfig = {
  name: "Akshara",
  slug: "akshara",
  version: "0.1.0",
  orientation: "portrait",
  scheme: "akshara",
  userInterfaceStyle: "light",
  backgroundColor: "#FAF6EE",
  ios: {
    supportsTablet: true,
    bundleIdentifier: "com.akshara.app",
  },
  android: {
    package: "com.akshara.app",
  },
  web: {
    bundler: "metro",
    output: "static",
    splash: {
      backgroundColor: "#FAF6EE",
      resizeMode: "contain",
    },
  },
  plugins: ["expo-router"],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiUrl,
  },
};

export default config;
