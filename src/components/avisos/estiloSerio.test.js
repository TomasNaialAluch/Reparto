// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('./avisos.css', import.meta.url), 'utf8');

describe('panel de avisos, estilo serio', () => {
  it('usa azul marino y dorado, y esquinas rectas', () => {
    expect(css).toMatch(/\.avisos-panel \{[^}]*#14243a/);
    expect(css).toMatch(/\.avisos-panel \{[^}]*#C9A24A/);
    expect(css).toMatch(/\.avisos-panel \{[^}]*border-radius: 2px/);
    expect(css).toMatch(/\.avisos-fila[^{]*\{ border-radius: 2px/);
  });
  it('el botón de sonido pendiente se destaca en dorado', () => {
    expect(css).toMatch(/\.avisos-panel \.avisos-control-falta \{[^}]*background: #C9A24A/);
  });
});
