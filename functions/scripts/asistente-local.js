// Sirve las funciones del asistente en esta compu, para verlas sin publicar.
// Usa la base y el Gemini REALES del proyecto, con las credenciales de gcloud de la compu.
//   GCLOUD_PROJECT=mireparto-14d64 node --env-file=.env.local scripts/asistente-local.js
import express from 'express';
import { chatAsistente, confirmarAccion, consumoAsistente } from '../src/asistente.js';

const funciones = { chatAsistente, confirmarAccion, consumoAsistente };
const app = express();
app.use(express.json({ limit: '1mb' }));
app.all('/:proyecto/:region/:nombre', (req, res) => {
  const fn = funciones[req.params.nombre];
  if (!fn) return res.sendStatus(404);
  res.on('finish', () => console.log(new Date().toLocaleTimeString('es-AR'), req.method, req.params.nombre, res.statusCode));
  return fn(req, res);
});
app.listen(5001, '127.0.0.1', () => console.log('Asistente local en http://127.0.0.1:5001'));
