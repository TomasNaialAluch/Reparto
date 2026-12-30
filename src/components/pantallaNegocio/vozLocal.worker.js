// La voz de la pantalla para los textos que cambian: boletas, clima y noticias.
// Corre en la compu del monitor: los nombres y los montos no se mandan a ningún lado.
// La primera vez baja la voz (unos 400 MB) y queda guardada en el navegador.
// Voz: Supertonic 3 (huggingface.co/Supertone/supertonic-3), licencia OpenRAIL-M: permite uso comercial y pide avisar que
// la voz es artificial (lo dice la pantalla). El armado sigue el ejemplo de Supertone Inc. (github.com/supertone-inc/supertonic, MIT).
import * as ort from 'onnxruntime-web/wasm';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';

// La versión va fija: si algún día cambian los archivos de origen, la voz sigue siendo la misma.
const ORIGEN = 'https://huggingface.co/Supertone/supertonic-3/resolve/3cadd1ee6394adea1bd021217a0e650ede09a323/';
const VOZ = 'F3'; // la misma de scripts/grabar-voz.py
const PASOS = 5;
const VELOCIDAD = 0.98;

const bajar = async (archivo) => {
  const url = ORIGEN + archivo;
  const caja = await caches.open('pantalla-voz-2').catch(() => null);
  const guardado = await caja?.match(url);
  if (guardado) return guardado;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  await caja?.put(url, r.clone()).catch(() => {}); // sin lugar en el disco: se baja de nuevo la próxima
  return r;
};
const json = async (archivo) => (await bajar(archivo)).json();
const red = async (nombre) => ort.InferenceSession.create(await (await bajar(`onnx/${nombre}.onnx`)).arrayBuffer(), { executionProviders: ['wasm'] });

const f32 = (datos, forma) => new ort.Tensor('float32', Float32Array.from(datos), forma);

const motor = (async () => {
  caches.delete('pantalla-voz').catch(() => {}); // la voz anterior
  ort.env.wasm.wasmPaths = { wasm: new URL(ortWasm, self.location.href).href, mjs: new URL(ortMjs, self.location.href).href };
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  const [cfg, letras, estilo] = await Promise.all([json('onnx/tts.json'), json('onnx/unicode_indexer.json'), json(`voice_styles/${VOZ}.json`)]);
  // De a una: así no hace falta tener todos los archivos en memoria a la vez.
  const duracion = await red('duration_predictor');
  const lector = await red('text_encoder');
  const forma = await red('vector_estimator');
  const sonido = await red('vocoder');
  const tensor = (e) => f32(e.data.flat(Infinity), e.dims);
  return { cfg, letras, duracion, lector, forma, sonido, ttl: tensor(estilo.style_ttl), dp: tensor(estilo.style_dp) };
})();
motor.then(() => self.postMessage({ lista: true }), (e) => self.postMessage({ lista: false, error: String(e) }));

const limpiar = (t) => {
  const s = t.replace(/[–—‑]/g, '-').replace(/[“”]/g, '"').replace(/[‘’´`]/g, "'").replace(/[_[\]|/#→←©\\]|\p{Extended_Pictographic}/gu, ' ').replace(/\s+/g, ' ').trim();
  return `<es>${/[.!?;:,'")\]}…»]$/.test(s) ? s : `${s}.`}</es>`.normalize('NFKD');
};
const azar = () => Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(2 * Math.PI * Math.random());

const hablar = async (texto) => {
  const m = await motor;
  const t = limpiar(texto);
  const ids = BigInt64Array.from([...Array(t.length).keys()], (i) => BigInt(m.letras[t.charCodeAt(i)] ?? -1));
  const text_ids = new ort.Tensor('int64', ids, [1, t.length]);
  const text_mask = f32(new Float32Array(t.length).fill(1), [1, 1, t.length]);
  const segundos = (await m.duracion.run({ text_ids, style_dp: m.dp, text_mask })).duration.data[0] / VELOCIDAD;
  const { text_emb } = await m.lector.run({ text_ids, style_ttl: m.ttl, text_mask });
  const hz = m.cfg.ae.sample_rate;
  const muestras = Math.floor(segundos * hz);
  const largo = Math.ceil(muestras / (m.cfg.ae.base_chunk_size * m.cfg.ttl.chunk_compress_factor));
  const alto = m.cfg.ttl.latent_dim * m.cfg.ttl.chunk_compress_factor;
  const latent_mask = f32(new Float32Array(largo).fill(1), [1, 1, largo]);
  let x = f32(Float32Array.from({ length: alto * largo }, azar), [1, alto, largo]);
  for (let paso = 0; paso < PASOS; paso += 1) {
    const r = await m.forma.run({ noisy_latent: x, text_emb, style_ttl: m.ttl, latent_mask, text_mask, current_step: f32([paso], [1]), total_step: f32([PASOS], [1]) });
    x = r.denoised_latent;
  }
  const { wav_tts } = await m.sonido.run({ latent: x });
  return { pcm: Float32Array.from(wav_tts.data.subarray(0, muestras)), hz };
};

let turno = Promise.resolve(); // de a un pedido por vez
self.onmessage = ({ data: { n, texto } }) => {
  turno = turno.then(async () => {
    try { const r = await hablar(texto); self.postMessage({ n, ...r }, [r.pcm.buffer]); } catch (e) { self.postMessage({ n, error: String(e) }); }
  });
};
