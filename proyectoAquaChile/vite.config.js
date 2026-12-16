import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// Las integraciones externas (Google Calendar, Drive, Gemini, Resend) viven en el backend:
// el frontend no lleva claves ni tokens en su bundle.
export default defineConfig(() => {
  return {
    plugins: [react()],
    test: {
      environment: 'jsdom',
      setupFiles: './src/testing/setup.js',
      coverage: {
        provider: 'v8',
        reporter: ['text', 'html', 'json-summary'],
        include: ['src/**/*.{js,jsx}'],
        exclude: ['src/main.jsx', 'src/testing/**'],
        thresholds: {
          lines: 85,
        },
      },
    },
  }
})
