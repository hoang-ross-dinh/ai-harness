import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// One config for the web build and the tests. The web root is `web/`, and the build lands in `dist/web/`, where the server looks for it.
export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: { outDir: '../dist/web', emptyOutDir: true },
  test: { root: '.', include: ['tests/**/*.test.{ts,tsx}'], environment: 'node' },
})
