import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const target = process.env.API_ORIGIN || 'http://127.0.0.1:8080'
const proxy = { '/api': target, '/images/pet-placeholder.svg': target }
export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
  build: { target: 'es2022' },
})
