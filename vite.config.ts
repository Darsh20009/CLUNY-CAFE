import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { existsSync } from "node:fs";
import path from "path";
import { fileURLToPath } from "url";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let isProductionBuild = false;
const optimizedImportedImages: Plugin = {
  name: "prefer-optimized-imported-images",
  enforce: "pre",
  configResolved(config) {
    isProductionBuild = config.command === "build";
  },
  async resolveId(source, importer, options) {
    if (
      !isProductionBuild ||
      !importer ||
      source.includes("?") ||
      !/\.(png|jpe?g)$/i.test(source)
    ) {
      return null;
    }

    const resolved = await this.resolve(source, importer, {
      ...options,
      skipSelf: true,
    });
    if (!resolved || resolved.external) return null;

    const sourcePath = resolved.id.split("?")[0];
    const extension = path.extname(sourcePath);
    if (!/\.(png|jpe?g)$/i.test(extension)) return null;

    const webpPath = sourcePath.slice(0, -extension.length) + ".optimized.webp";
    return existsSync(webpPath) ? webpPath : null;
  },
};

export default defineConfig({
  plugins: [
    optimizedImportedImages,
    react(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "client", "src"),
      "@shared": path.resolve(__dirname, "shared"),
      "@assets": path.resolve(__dirname, "attached_assets"),
    },
    dedupe: ['react', 'react-dom'],
  },
  root: path.resolve(__dirname, "client"),
  build: {
    outDir: path.resolve(__dirname, "dist/public"),
    emptyOutDir: true,
    chunkSizeWarningLimit: 1000,
    minify: process.env.NODE_ENV === 'production' ? 'esbuild' : false,
    target: 'es2020',
    cssMinify: process.env.NODE_ENV === 'production',
    rollupOptions: {
      // Capacitor packages only exist in the native iOS/Android runtime.
      // Externalizing them prevents Vite from trying to bundle them during
      // the web production build (Render, Vercel, etc.).
      external: [
        '@capacitor/browser',
        '@capacitor/core',
        '@capacitor/ios',
        '@capacitor/app',
        '@capacitor/haptics',
        '@capacitor/keyboard',
        '@capacitor/status-bar',
        '@capacitor/push-notifications',
        '@vladmandic/face-api',
      ],
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-ui': ['@radix-ui/react-dialog', '@radix-ui/react-dropdown-menu', '@radix-ui/react-tabs', '@radix-ui/react-select'],
          'vendor-query': ['@tanstack/react-query'],
          'vendor-utils': ['date-fns', 'clsx', 'tailwind-merge'],
        },
      },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 5000,
    allowedHosts: true,
    hmr: process.env.REPL_ID
      ? { host: process.env.REPLIT_DEV_DOMAIN, clientPort: 443, protocol: "wss" }
      : { clientPort: 5000 },
    fs: {
      strict: false,
    },
  },
  optimizeDeps: {
    include: ['react', 'react-dom', '@tanstack/react-query', 'wouter', 'lucide-react', 'i18next', 'react-i18next'],
    exclude: ['@vladmandic/face-api', 'face-api.js', 'sharp'],
  },
});
