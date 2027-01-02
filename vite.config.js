import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Solo en `npm run dev`: los titulares del Inicio los busca esta compu, así el widget se ve aunque la función noticiasInicio
// no esté publicada (los diarios no dejan que los lea el navegador). Se guardan 15 minutos.
const noticiasLocales = () => {
  let guardado = null;
  return {
    name: 'noticias-locales',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/noticias-local', async (_req, res) => {
        try {
          if (!guardado || Date.now() - guardado.generado > 15 * 60e3) {
            const { armarNoticiasInicio } = await import('./functions/src/noticiasInicioDatos.js')
            guardado = await armarNoticiasInicio({ ahora: Date.now() }) || guardado
          }
        } catch (e) { server.config.logger.warn(`noticias locales: ${e.message}`) }
        res.statusCode = guardado ? 200 : 502
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify(guardado))
      })
    }
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), noticiasLocales()],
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
