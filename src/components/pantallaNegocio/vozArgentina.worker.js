// La voz argentina (Piper, "Daniela", es_AR) para los textos que cambian: boletas, clima y noticias.
// Corre en la compu del monitor: los nombres y los montos no se mandan a ningún lado.
// La primera vez baja la voz (unos 115 MB) y queda guardada en el navegador.
// Voz: huggingface.co/rhasspy/piper-voices (datos de OpenSLR 61, CC BY-SA 4.0). Pronunciación: espeak-ng (GPL-3.0).
import * as ort from 'onnxruntime-web/wasm';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import fonemasJs from '@diffusionstudio/piper-wasm/build/piper_phonemize.js?raw';
import fonemasWasm from '@diffusionstudio/piper-wasm/build/piper_phonemize.wasm?url';
import fonemasDatos from '@diffusionstudio/piper-wasm/build/piper_phonemize.data?url';

// La versión va fija: si algún día cambia el archivo de origen, la voz sigue siendo la misma.
const MODELO = 'https://huggingface.co/rhasspy/piper-voices/resolve/b35e8d70c72a6e090b48d2886a80bce91d8a9593/es/es_AR/daniela/high/es_AR-daniela-high.onnx';
const HZ = 22050;
const ESCALAS = [0.4, 1.2, 0.5]; // variación, lentitud, ritmo: así se entiende mejor

const bajar = async (url) => {
  const caja = await caches.open('pantalla-voz').catch(() => null);
  const guardado = await caja?.match(url);
  if (guardado) return guardado.arrayBuffer();
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  await caja?.put(url, r.clone()).catch(() => {}); // sin lugar en el disco: se baja de nuevo la próxima
  return r.arrayBuffer();
};

const crearFonemas = new Function(`${fonemasJs};return createPiperPhonemize;`)();
const archivosFonemas = Promise.all([fonemasWasm, fonemasDatos].map((u) => fetch(u).then((r) => r.blob()).then((b) => URL.createObjectURL(b))));

const aFonemas = async (texto) => {
  const [wasm, datos] = await archivosFonemas;
  let salida = null;
  const m = await crearFonemas({
    noInitialRun: true, print: (t) => { salida = JSON.parse(t).phoneme_ids; }, printErr: () => {},
    locateFile: (u) => (u.endsWith('.wasm') ? wasm : u.endsWith('.data') ? datos : u),
  });
  m.callMain(['-l', 'es-419', '--input', JSON.stringify([{ text: texto }]), '--espeak_data', '/espeak-ng-data']);
  if (!salida) throw new Error('No se pudo leer el texto');
  return salida;
};

const sesion = (async () => {
  ort.env.wasm.wasmPaths = { wasm: new URL(ortWasm, self.location.href).href, mjs: new URL(ortMjs, self.location.href).href };
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  return ort.InferenceSession.create(await bajar(MODELO), { executionProviders: ['wasm'] });
})();
sesion.then(() => self.postMessage({ lista: true }), (e) => self.postMessage({ lista: false, error: String(e) }));

let turno = Promise.resolve(); // de a un pedido por vez
self.onmessage = ({ data: { n, texto } }) => {
  turno = turno.then(async () => {
    try {
      const s = await sesion;
      const f = await aFonemas(texto);
      const { output } = await s.run({
        input: new ort.Tensor('int64', BigInt64Array.from(f, BigInt), [1, f.length]),
        input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(f.length)]), [1]),
        scales: new ort.Tensor('float32', Float32Array.from(ESCALAS), [3]),
      });
      const pcm = Float32Array.from(output.data);
      self.postMessage({ n, pcm, hz: HZ }, [pcm.buffer]);
    } catch (e) { self.postMessage({ n, error: String(e) }); }
  });
};
