import path from "path"
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
const commit = (process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || 'local').slice(0, 12)
const buildId = `${commit}-${Date.now().toString(36)}`

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'lexi-tracker-emit-version-json',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify({ buildId }),
        })
      },
    },
  ],
  define: {
    __APP_BUILD_ID__: JSON.stringify(buildId),
  },
  optimizeDeps: {
    // Lazy-loaded pages import Base UI subpaths. Pre-bundling them together
    // avoids a first-navigation reload and duplicate React runtime in dev.
    include: [
      "@base-ui/react/button",
      "@base-ui/react/checkbox",
      "@base-ui/react/dialog",
      "@base-ui/react/input",
      "@base-ui/react/menu",
      "@base-ui/react/merge-props",
      "@base-ui/react/popover",
      "@base-ui/react/select",
      "@base-ui/react/separator",
      "@base-ui/react/switch",
      "@base-ui/react/tabs",
      "@base-ui/react/tooltip",
      "@base-ui/react/use-render",
    ],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'shared-ui',
              test: /[\\/](node_modules[\\/](lucide-react|date-fns|@base-ui)|src[\\/]components[\\/]ui)[\\/]/,
              minShareCount: 2,
            },
            {
              name: 'shared-app',
              test: /[\\/]src[\\/](components|features|lib|stores|ai|sync|app|contracts)[\\/]/,
              minShareCount: 2,
            },
          ],
        },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
})
