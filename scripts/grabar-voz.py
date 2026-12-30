"""Graba los textos fijos de la publicidad con la misma voz que lee las boletas (Supertonic 3, voz F3).
Se corre solo si cambia un texto de src/utils/presentacion.js (hacen falta node y ffmpeg):
  pip install supertonic
  python scripts/grabar-voz.py          todos
  python scripts/grabar-voz.py qr chat  solo esos
Licencia de la voz: OpenRAIL-M (huggingface.co/Supertone/supertonic-3). Mismos valores que vozLocal.worker.js.
Cada toma sale un poco distinta: escuchar el resultado y repetir la que no guste.
"""
import json, pathlib, subprocess, sys
import numpy as np
from supertonic import TTS

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SALIDA = RAIZ / 'src/assets/pantalla/voz'
JS = "import('./src/utils/presentacion.js').then((m) => console.log(JSON.stringify(m.armarPresentacion(Object.fromEntries(m.PARTES.map((p) => [p.id, true]))).map((e) => [e.id, e.texto]))))"
textos = json.loads(subprocess.check_output(['node', '-e', JS], cwd=RAIZ, text=True))
textos += [['boleta', '¡Listo! Esta es tu boleta.'], ['prueba', '¡Gracias por venir!']]

tts = TTS(auto_download=True)
voz = tts.get_voice_style(voice_name='F3')
for id_, texto in textos:
    if len(sys.argv) > 1 and id_ not in sys.argv[1:]:
        continue
    wav, _ = tts.synthesize(texto, voice_style=voz, lang='es', total_steps=8, speed=0.98)
    audio = np.concatenate([np.zeros(int(tts.sample_rate * 0.12)), np.asarray(wav).reshape(-1)]).astype(np.float32)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(tts.sample_rate), '-ac', '1', '-i', '-',
                    '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-b:a', '80k', str(SALIDA / f'{id_}.mp3')], input=audio.tobytes(), check=True)
    print(id_, flush=True)
