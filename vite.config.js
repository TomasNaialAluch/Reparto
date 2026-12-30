import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2015',
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          firebase: ['firebase/app', 'firebase/firestore', 'firebase/auth'],
          bootstrap: ['bootstrap', 'react-bootstrap']
        }
      }
    }
  },
  // La usa solo la voz de /pantalla. Sin esto, en desarrollo la página se recarga sola la primera vez.
  optimizeDeps: { include: ['onnxruntime-web/wasm'] },
  server: {
    port: 5173,
    strictPort: true
  }
})
