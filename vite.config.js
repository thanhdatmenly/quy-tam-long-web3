import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: true, // <-- Sếp thêm đúng 3 dòng này vào là ông bảo vệ cho qua!
  }
})
