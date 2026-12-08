// Test-only Vite config for the UAT retest (_tools/start_portal_uat.bat): portal on port 5176, /api forwarded to the
// API on localhost:5080, so the browser only talks to one address. Safe to delete; the normal config is vite.config.ts.
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
  server: { port: 5176, strictPort: true, proxy: { '/api': 'http://localhost:5080' } },
})
