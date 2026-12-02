import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { defineConfig } from "wxt";

export default defineConfig({
  manifestVersion: 3,
  srcDir: "src",
  modules: ["@wxt-dev/module-react"],
  imports: false,
  react: {
    vitePluginsBefore: [
      tanstackRouter({
        target: "react",
        quoteStyle: "double",
        semicolons: true,
      }),
    ],
  },
  manifest: ({ browser }) => ({
    // action.openPopup requires Chrome 127 for extensions not installed by policy.
    ...(browser === "chrome" ? { minimum_chrome_version: "127" } : {}),
    ...(browser === "firefox" ? { browser_specific_settings: { gecko: { strict_min_version: "128.0" } } } : {}),
    permissions: ["storage"],
    // Allow cross-origin requests to user-configured RPC nodes in production builds.
    host_permissions: ["http://*/*", "https://*/*"],
  }),
  vite: () => ({
    plugins: [tailwindcss()],
    define: {
      process: { env: {} },
    },
  }),
});
