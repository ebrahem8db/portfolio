import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' keeps every asset path relative, so the same build works on ebrahemdb.me,
// on a GitHub Pages sub-path, or opened from any folder on a server.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    chunkSizeWarningLimit: 900,
    // two pages: the site itself and the content dashboard
    rollupOptions: { input: { main: 'index.html', admin: 'admin.html' } },
  },
})
