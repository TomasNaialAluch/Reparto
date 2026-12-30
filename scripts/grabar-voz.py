"""Graba los textos fijos de la publicidad con la voz argentina (Piper, "Daniela", es_AR).
Se corre solo si cambia un texto de src/utils/presentacion.js:
  pip install piper-tts   (y tener ffmpeg y node)
  python scripts/grabar-voz.py es_AR-daniela-high.onnx
La voz se baja de huggingface.co/rhasspy/piper-voices (datos OpenSLR 61, CC BY-SA 4.0). Mismos valores que vozArgentina.worker.js.
Cada toma sale un poco distinta: escuchar el resultado y repetir la que no se entienda.
"""
import json, pathlib, subprocess, sys, tempfile, wave
from piper import PiperVoice, SynthesisConfig

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SALIDA = RAIZ / 'src/assets/pantalla/voz'
JS = "import('./src/utils/presentacion.js').then((m) => console.log(JSON.stringify(m.armarPresentacion(Object.fromEntries(m.PARTES.map((p) => [p.id, true]))).map((e) => [e.id, e.texto]))))"
textos = json.loads(subprocess.check_output(['node', '-e', JS], cwd=RAIZ, text=True))
textos += [['boleta', '¡Listo! Esta es tu boleta.'], ['prueba', '¡Gracias por venir!']]

voz = PiperVoice.load(sys.argv[1])
SALIDA.mkdir(parents=True, exist_ok=True)
for id_, texto in textos:
    with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
        with wave.open(tmp.name, 'wb') as w:
            for i, parte in enumerate(voz.synthesize(texto, SynthesisConfig(length_scale=1.2, noise_scale=0.4, noise_w_scale=0.5))):
                if i == 0:
                    w.setframerate(parte.sample_rate); w.setsampwidth(2); w.setnchannels(1)
                else:
                    w.writeframes(bytes(int(parte.sample_rate * 0.18) * 2))
                w.writeframes(parte.audio_int16_bytes)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', tmp.name, '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-b:a', '80k', str(SALIDA / f'{id_}.mp3')], check=True)
    print(id_)
