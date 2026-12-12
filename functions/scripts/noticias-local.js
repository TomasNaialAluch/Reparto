// Prueba local del portal: `node scripts/noticias-local.js` y en la raíz
// `VITE_NOTICIAS_URL=http://127.0.0.1:8788 npx vite`.
import { createServer } from 'node:http';
import { armarPortal } from '../src/portalFuentes.js';

createServer(async (_req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(await armarPortal()));
}).listen(8788, '127.0.0.1', () => console.log('Portal de noticias en http://127.0.0.1:8788'));
