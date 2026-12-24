import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: { outDir: '../dist/public', emptyOutDir: true },
  server: { fs: { deny: ['.env', '.env.*', '**/.git/**', '**/*.pem', '**/*.crt', '**/server/**', '**/tests/**', '**/.local/**'] } }
})
