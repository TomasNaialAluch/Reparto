// Sirve las funciones del asistente en esta compu, para verlas sin publicar.
// Usa la base y el Gemini REALES del proyecto, con las credenciales de gcloud de la compu.
//   GCLOUD_PROJECT=mireparto-14d64 node --env-file=.env.local scripts/asistente-local.js
import express from 'express';
import { chatAsistente, confirmarAccion, consumoAsistente } from '../src/asistente.js';

const funciones = { chatAsistente, confirmarAccion, consumoAsistente };
const app = express();
app.use(express.json({ limit: '1mb' }));
// Solo en esta compu: cualquier cuenta de Google con la que se entre queda autorizada para probar.
// La función igual verifica que el token sea auténtico; el acceso anónimo sigue sin poder.
const autorizarParaProbar = (req) => {
  const parte = (req.headers.authorization || '').split('.')[1];
  if (!parte) return;
  const { email } = JSON.parse(Buffer.from(parte, 'base64url').toString());
  const lista = (process.env.ASISTENTE_CORREOS || '').split(',');
  if (email && !lista.includes(email)) process.env.ASISTENTE_CORREOS = [...lista, email].join(',');
};

app.all('/:proyecto/:region/:nombre', (req, res) => {
  if (req.method === 'POST') autorizarParaProbar(req);
  const fn = funciones[req.params.nombre];
  if (!fn) return res.sendStatus(404);
  res.on('finish', () => console.log(new Date().toLocaleTimeString('es-AR'), req.method, req.params.nombre, res.statusCode));
  return fn(req, res);
});
app.listen(5001, '127.0.0.1', () => console.log('Asistente local en http://127.0.0.1:5001'));
