import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Served from GitHub Pages at https://raunak42.github.io/hijack-meter/
export default defineConfig({
  base: '/hijack-meter/',
  plugins: [react(), tailwindcss()],
})
