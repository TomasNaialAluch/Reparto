// Estilos y nombres compartidos de la página de zonas y recorridos (mismos colores que Pedidos y Facturación).
export const AZUL = '#0f2336';
export const DORADO = '#b7892b';
export const BORDE = '#c3ccd5';
export const caja = { background: '#fff', border: `1px solid ${BORDE}`, borderTop: `3px solid ${DORADO}`, borderRadius: 4, padding: 14, marginBottom: 14, color: '#14212b' };
export const entrada = { padding: '8px 10px', border: `1px solid ${BORDE}`, borderRadius: 4, fontSize: '1rem', minHeight: 44, width: '100%', maxWidth: '100%', background: '#fff', color: '#14212b' };
export const boton = (oscuro = true) => ({
  minHeight: 44, padding: '8px 16px', borderRadius: 4, fontSize: '0.875rem', fontWeight: oscuro ? 600 : 500, cursor: 'pointer', touchAction: 'manipulation',
  display: 'inline-flex', alignItems: 'center', gap: 6,
  border: oscuro ? 'none' : `1px solid ${BORDE}`, background: oscuro ? AZUL : '#fff', color: oscuro ? '#fff' : AZUL,
});
export const NOMBRES_DIA = { 1: 'Lun', 2: 'Mar', 3: 'Mié', 4: 'Jue', 5: 'Vie', 6: 'Sáb' };
export const DIAS_LARGO = { 1: 'Lunes', 2: 'Martes', 3: 'Miércoles', 4: 'Jueves', 5: 'Viernes', 6: 'Sábado' };
export const DIA_DE_LA_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const COLORES_ZONA = ['#6A8899', '#1fb5a8', '#e07a5f', '#8e6bbf', '#b7892b', '#3d9970', '#c0392b'];

