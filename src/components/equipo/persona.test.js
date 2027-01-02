import { describe, expect, it } from 'vitest';
import { desdeDatos, desdeFicha, faltaEnClave, faltaEnPersona, haciaDatos, horarioDe, proponerUsuario, textoHorario } from './persona';

describe('persona del equipo', () => {
  it('propone un usuario que el servidor acepta', () => {
    expect(proponerUsuario('  José Pérez Ñandú ')).toBe('jose.perez.nandu');
    expect(proponerUsuario('¡!')).toBe('');
  });
  it('va y vuelve entre el asistente y el formulario', () => {
    const d = { nombre: 'Juan', usuario: 'juan', permisos: ['chofer'], desde: '07:00', hasta: '15:00', dias: ['Lunes', 'Sábado'] };
    expect(haciaDatos(desdeDatos(d))).toEqual(d);
    expect(horarioDe(desdeDatos({ nombre: 'Juan' }))).toBeNull();
    expect(desdeDatos({ nombre: 'Juan Gómez' }).usuario).toBe('juan.gomez');
  });
  it('lee una ficha', () => {
    const f = desdeFicha({ id: 'juan@equipo.latrinidad.invalid', nombre: 'Juan', permisos: ['kilos'], horario: { desdeMin: 420, hastaMin: 900, dias: [1] } });
    expect(f).toMatchObject({ usuario: 'juan', desde: '07:00', hasta: '15:00', conHorario: true });
    expect(textoHorario({ desdeMin: 420, hastaMin: 900, dias: [1, 2] })).toBe('De 07:00 a 15:00: lunes, martes');
  });
  it('dice qué falta', () => {
    const bien = desdeDatos({ nombre: 'Juan', permisos: ['chofer'] });
    expect(faltaEnPersona(bien)).toBe('');
    expect(faltaEnPersona({ ...bien, usuario: 'ju an' })).toMatch(/sin espacios/);
    expect(faltaEnPersona({ ...bien, permisos: [] })).toMatch(/qué va a hacer/);
    expect(faltaEnPersona({ ...bien, conHorario: true, dias: [] })).toMatch(/qué días/);
    expect(faltaEnClave('1234567')).toMatch(/8/);
    expect(faltaEnClave('12345678')).toBe('');
  });
});
