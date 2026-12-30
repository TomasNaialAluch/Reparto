import { describe, expect, it } from 'vitest';
import { aBase64, aWav, crearOido, formatoParaGrabar, MAX_SEGUNDOS, reloj, seMandaDirecto, volumen } from './grabacion';
import { MAX_SEGUNDOS as MAX_SERVIDOR, revisarAudio } from '../../../../functions/src/interpretarAudio.js';

describe('notas de audio', () => {
  it('Android graba en webm y va directo; el iPhone en mp4 y se convierte', () => {
    expect(formatoParaGrabar((t) => t.includes('webm'))).toBe('audio/webm;codecs=opus');
    expect(formatoParaGrabar((t) => t === 'audio/mp4')).toBe('audio/mp4');
    expect(formatoParaGrabar(() => false)).toBe('');
    expect([seMandaDirecto('audio/webm;codecs=opus'), seMandaDirecto('audio/mp4'), seMandaDirecto('')]).toEqual([true, false, false]);
  });
  it('el WAV más largo que arma la página lo acepta el servidor', () => {
    expect(MAX_SERVIDOR).toBe(MAX_SEGUNDOS);
    const audio = aBase64(aWav(new Float32Array(16000 * MAX_SEGUNDOS)));
    expect(audio.length).toBeLessThan(9_000_000);
    expect(revisarAudio({ audio, mime: 'audio/wav' }).mime).toBe('audio/wav');
  });
  it('el silencio no se manda, y si el aparato no deja medir no frena el audio', () => {
    const con = (v, n = 20) => { const o = crearOido(); for (let i = 0; i < n; i += 1) o.oir(v); return o.hayVoz(); };
    expect([con(0.001), con(0.05), con(0)]).toEqual([false, true, true]);
    expect(volumen(new Float32Array([0.5, -0.5]))).toBe(0.5);
  });
  it('reloj', () => expect([reloj(0), reloj(7.9), reloj(90)]).toEqual(['0:00', '0:07', '1:30']));
});
