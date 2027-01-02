import React, { useEffect, useState } from 'react';
import { buscarAccion } from '../../utils/arbolApp';
import { Aviso, Tarjeta } from './cajas';
import { fotoDePago, imprimirAccion } from './muestras';
import { imprimirComprobante } from '../facturacion/boletas/imprimirComprobante';
import { leerUno } from '../../acciones/lecturas';
import logoBlanco from '../../assets/facturacion/logo-trinidad-blanco.png?url';
import { datosComprobante } from '../../utils/comprobanteNoFiscal';
import { descargarPdf, nombreDeArchivo } from '../../utils/impresion/descargarComprobante';
import { fuentesComprobanteCss } from '../../utils/impresion/fuentesComprobante';
import { htmlComprobanteMail, MEDIDAS } from '../../utils/impresion/htmlComprobanteColor';

// Algo para ver o imprimir: no guarda nada, así que no se confirma. Se lee de la base recién al tocar el botón.

const Foto = ({ id }) => {
  const [foto, setFoto] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { let vivo = true; fotoDePago(id).then((f) => vivo && setFoto(f), (e) => { console.error(e); if (vivo) setError(/foto|está/.test(e.message) ? e.message : 'No se pudo abrir la foto. Probá de nuevo.'); }); return () => { vivo = false; }; }, [id]);
  if (error) return <Aviso rojo>{error}</Aviso>;
  if (!foto) return <Aviso>Buscando la foto…</Aviso>;
  return (
    <>
      {!foto.esPdf && <img src={foto.url} alt="Comprobante que mandó el cliente" className="as-foto" />}
      <div className="as-botones"><a className="as-btn as-btn--ok as-btn--link" href={foto.url} target="_blank" rel="noopener noreferrer">{foto.esPdf ? 'Abrir el PDF' : 'Ver más grande'}</a></div>
    </>
  );
};

const comprobante = async ({ boleta }, enPdf) => {
  const b = await leerUno('boletas_venta', boleta.id);
  if (!b) throw new Error('No encuentro esa boleta.');
  const ficha = b.clienteId ? await leerUno('contactos', b.clienteId) : null;
  if (!enPdf) { await imprimirComprobante(b, { ficha }); return; }
  const d = datosComprobante(b, { direccionCliente: ficha?.domicilioFiscal || ficha?.fiscal?.domicilioFiscal || '' });
  const html = htmlComprobanteMail(d, { logo: new URL(logoBlanco, window.location.href).href, fuentesCss: fuentesComprobanteCss() });
  const hojas = Math.max(1, (html.match(/class="sheet"/g) || []).length);
  await descargarPdf({ html, ancho: MEDIDAS.mail.ancho, alto: hojas * MEDIDAS.mail.alto, selector: '.sheet', hoja: [210, 148.5], altoBloqueMm: 148.5, porPagina: 1 }, nombreDeArchivo(d));
};

const Imprimir = ({ accion, datos }) => {
  const [estado, setEstado] = useState('');
  const [error, setError] = useState('');
  const esBoleta = buscarAccion(accion).muestra === 'comprobante';
  const hacer = async (que) => {
    setEstado(que); setError('');
    // Los errores de la base vienen en inglés y con código: esos no se muestran tal cual.
    try { await (esBoleta ? comprobante(datos, que === 'pdf') : imprimirAccion(accion, datos)); } catch (e) { console.error(e); setError(e.code || !e.message ? 'No se pudo. Fijate que tengas permiso y probá de nuevo.' : e.message); } finally { setEstado(''); }
  };
  return (
    <>
      {error && <Aviso rojo>{error}</Aviso>}
      <div className="as-botones">
        <button type="button" className="as-btn as-btn--ok" disabled={!!estado} onClick={() => hacer('imprimir')}>{estado === 'imprimir' ? 'Abriendo…' : 'Imprimir'}</button>
        {esBoleta && <button type="button" className="as-btn as-btn--no" disabled={!!estado} onClick={() => hacer('pdf')}>{estado === 'pdf' ? 'Armando…' : 'Bajar PDF'}</button>}
      </div>
    </>
  );
};

const TarjetaMuestra = ({ accion: a }) => {
  const def = buscarAccion(a.accion);
  if (!def?.muestra) return null;
  const sobre = String(a.resumen || '').replace(`${def.nombre}: `, '');
  return (
    <Tarjeta tipo={sobre === def.nombre ? '' : def.nombre} resumen={sobre}>
      {def.muestra === 'foto' ? <Foto id={a.datos.pago.id} /> : <Imprimir accion={a.accion} datos={a.datos} />}
    </Tarjeta>
  );
};
export default TarjetaMuestra;
