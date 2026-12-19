// Prueba de Facturación sin Firebase real: `npm run demo`
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const falso = fileURLToPath(new URL('./demo/firebase-demo.js', import.meta.url));
export default defineConfig({
  root: fileURLToPath(new URL('./demo', import.meta.url)),
  plugins: [react()],
  server: { port: 5190, open: true, fs: { allow: ['..'] } },
  resolve: { alias: {
    'firebase/firestore': falso, 'firebase/app': falso, 'firebase/auth': falso, 'firebase/functions': falso, 'firebase/storage': falso,
  } },
});
