import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  root: 'apps/web',
  plugins: [react()],
  build: {
    outDir: process.env.VITE_MAPNOW_PILOT === 'enabled' ? '../../dist-pilot' : '../../dist',
    emptyOutDir: true,
    assetsDir: process.env.VITE_MAPNOW_PILOT === 'enabled' ? 'pilot-assets' : 'assets',
  },
  server: {
    host: '127.0.0.1',
    fs: { deny: ['.env', '.env.*', '**/.git/**', '**/.mapnow/**', '**/apps/worker/**'] },
  },
})
