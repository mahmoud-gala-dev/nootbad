import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/nootbad/',
  plugins: [react()],
  build: { outDir: 'dist', target: 'es2020' },
})
