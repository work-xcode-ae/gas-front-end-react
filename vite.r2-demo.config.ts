// R2 demo only (_tools/start_r2_demo.bat): portal on http://localhost:5178, /api forwarded to the R2 API on localhost:5081
// (the normal API on 5080 is held by another running copy). Safe to delete after the demo.
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('http://localhost:5178/api') },
  server: { port: 5178, strictPort: true, proxy: { '/api': 'http://localhost:5081' } },
})
