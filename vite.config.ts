import { defineConfig } from 'vite'
import path from 'node:path'
import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import electron from 'vite-plugin-electron/simple'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  build: {
    rollupOptions: {
      input: [path.join(__dirname, 'index.html'), path.join(__dirname, 'creator-yard.html')],
    },
  },
  plugins: [
    react(),
    electron({
      main: {
        // Shortcut of `build.lib.entry`.
        entry: 'electron/main.ts',
        vite: { define: { __TABINET_BASE__: JSON.stringify(process.env.TABINET_OFFICIAL_COMMIT ||
          (existsSync(path.join(__dirname, '.git')) ? execFileSync('git', ['rev-parse', 'HEAD'], {cwd:__dirname, encoding:'utf8'}).trim() : '')) } },
      },
      preload: {
        // Shortcut of `build.rollupOptions.input`.
        // Preload scripts may contain Web assets, so use the `build.rollupOptions.input` instead `build.lib.entry`.
        input: {
          preload: path.join(__dirname, 'electron/preload.ts'),
          'creator-preload': path.join(__dirname, 'electron/creator-preload.ts'),
        },
        vite: { build: { rollupOptions: { output: { inlineDynamicImports: false } } } },
      },
      // Ployfill the Electron and Node.js built-in modules for Renderer process.
      // See 👉 https://github.com/electron-vite/vite-plugin-electron-renderer
      renderer: {},
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
})
