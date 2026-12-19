import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Solo las pruebas de la app (src). Las de `functions` usan otro ejecutor.
export default defineConfig({ plugins: [react()], test: { include: ['src/**/*.test.{js,jsx}'] } });
