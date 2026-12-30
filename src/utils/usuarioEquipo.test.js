import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { DOMINIO_EQUIPO, mailDeIngreso, usuarioVisible } from './usuarioEquipo';

describe('usuarios del equipo', () => {
  it('usuario sin @ pasa al dominio interno y vuelve', () => {
    expect(mailDeIngreso(' Juan ')).toBe('juan@equipo.latrinidad.invalid');
    expect(mailDeIngreso('Ana@Mail.com')).toBe('ana@mail.com');
    expect(usuarioVisible('juan@equipo.latrinidad.invalid')).toBe('juan');
    expect(usuarioVisible('ana@mail.com')).toBe('ana@mail.com');
  });
  it('la página y el servidor usan el mismo dominio, uno que no recibe correos', () => {
    expect(DOMINIO_EQUIPO.endsWith('.invalid')).toBe(true);
    expect(readFileSync('functions/src/equipo.js', 'utf8')).toContain(`DOMINIO = '${DOMINIO_EQUIPO}'`);
  });
});
