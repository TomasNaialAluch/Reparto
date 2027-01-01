// Modal para crear o editar un contacto (proveedor y/o cliente). Lo usan Proveedores y Clientes y Pedidos.
// Se monta solo mientras está abierto, así el formulario siempre arranca con los valores correctos.
// Las funciones de guardado vienen de useContactos() de la página que lo abre.
import { useVendedores } from '../hooks/useVendedores';
import { CANALES, canalHabitual } from '../utils/vendedores';
import { esConsumidorFinal } from '../utils/consumidorFinal';
import { lazy, Suspense, useMemo, useState } from 'react';
import { EditorEtiquetas } from './Etiquetas';
const MapaGoogle = lazy(() => import('./pedidos/zonas/MapaGoogle')); // solo se baja (y cuenta como carga de mapa) si se activa
import { CLAVE_MAPS, ubicarDireccion } from '../utils/cargarGoogleMaps';
import { IconX } from './gestionSemanal/icons';
import { normalizarTelefonoAR, telefonosConNombre } from '../utils/whatsapp';
import { TIPOS_DOC, CONDICIONES_IVA, AYUDA_IVA, fiscalDeContacto, errorFiscal, formatearCuit } from '../utils/datosFiscales';

// Paleta NEWLOOK (ver README-NEWLOOK.md)
const C = {
  primary: '#6A8899',
  primarySoft: 'rgba(106,136,153,0.1)',
  text: '#212529',
  muted: '#5f666d',
  faint: '#6b7280',
  borderSoft: '#dde2e6',
};

const inputStyle = {
  width: '100%', border: '1px solid #ced4da', borderRadius: '8px',
  padding: '8px 12px', fontSize: '0.9rem', outline: 'none', background: '#fff',
};

const Label = ({ children }) => (
  <div style={{ fontSize: '0.68rem', fontWeight: 600, color: C.faint, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '5px' }}>
    {children}
  </div>
);

const ContactoFormModal = ({
  contacto = null, // null = nuevo
  rolesIniciales = { proveedor: true, cliente: true },
  nombreInicial = '',
  buscarExacto,
  buscarParecidos,
  crearContacto,
  actualizarContacto,
  onClose,
  onGuardado,
  etiquetasUsadas = [],
  etiquetasIniciales = [], // al crear desde una rama del árbol, el contacto nace con su etiqueta
  telefonoObligatorio = false, // los clientes fijos reciben el mensaje por WhatsApp: sin número no hay nada que mandar
  titulo = null,
  variante = null, // 'facturacion': mismo formulario con el estilo sobrio de la zona de Facturación
}) => {
  const seguro = variante === 'facturacion';
  const { activos: vendedores } = useVendedores();
  const [form, setForm] = useState(() => (contacto ? {
    nombre: contacto.nombre || '',
    proveedor: !!contacto.roles?.proveedor,
    cliente: !!contacto.roles?.cliente,
    telefonos: telefonosConNombre(contacto).length ? telefonosConNombre(contacto) : [{ numero: '', nombre: '' }], // el primero es el principal
    direccion: contacto.contacto?.direccion || '',
    alias: (contacto.alias || []).join(', '),
    etiquetas: contacto.etiquetas || [],
    notas: contacto.notas || '',
    vendedorId: contacto.vendedorId || '',
    canal: canalHabitual(contacto),
    fiscal: fiscalDeContacto(contacto),
  } : {
    nombre: nombreInicial,
    proveedor: !!rolesIniciales.proveedor,
    cliente: !!rolesIniciales.cliente,
    telefonos: [{ numero: '', nombre: '' }],
    direccion: '',
    alias: '',
    etiquetas: etiquetasIniciales,
    notas: '',
    vendedorId: '',
    canal: 'reparto',
    fiscal: fiscalDeContacto(null),
  }));
  // Dirección validada con Google (Geocoding): una sola consulta al salir del campo, no por cada tecla.
  const [validacion, setValidacion] = useState(null); // { estado: 'buscando'|'ok'|'no'|'error', texto, lat, lng, de }
  const validarDireccion = async () => {
    const d = form.direccion.trim();
    if (!CLAVE_MAPS || !d || validacion?.de === d) return;
    setValidacion({ estado: 'buscando', de: d });
    try {
      const r = await ubicarDireccion(d);
      setValidacion(r ? { estado: 'ok', texto: r.texto, lat: r.lat, lng: r.lng, de: d } : { estado: 'no', de: d });
    } catch (e) { console.error(e); setValidacion({ estado: 'error', de: d }); }
  };
  // Mapa con el pin: apagado por defecto. Prendido, se puede arrastrar el pin y eso queda como punto confirmado.
  const [mapaOn, setMapaOn] = useState(false);
  const [pinMovido, setPinMovido] = useState(null); // { lat, lng, de } (de = dirección para la que se movió)
  const direccionActual = form.direccion.trim();
  const ubicacionValida = pinMovido?.de === direccionActual
    ? { lat: pinMovido.lat, lng: pinMovido.lng, verificada: true }
    : (validacion?.estado === 'ok' && validacion.de === direccionActual ? { lat: validacion.lat, lng: validacion.lng, verificada: false } : null);
  const ubicGuardada = contacto?.contacto?.ubicacion;
  const pin = ubicacionValida || (contacto && ubicGuardada && direccionActual === (contacto.contacto?.direccion || '').trim() ? ubicGuardada : null);
  const [errorForm, setErrorForm] = useState('');
  const [guardando, setGuardando] = useState(false);

  const parecidos = useMemo(() => {
    if (contacto || !form.nombre.trim()) return [];
    return buscarParecidos(form.nombre);
  }, [contacto, form.nombre, buscarParecidos]);

  const guardar = async () => {
    const nombre = form.nombre.trim();
    if (!nombre) { setErrorForm('El nombre es obligatorio.'); return; }
    if (!form.proveedor && !form.cliente) { setErrorForm('Elegí al menos un rol: proveedor o cliente.'); return; }
    const telefonos = form.telefonos.filter((t) => t.numero.trim());
    if (telefonoObligatorio && !normalizarTelefonoAR(telefonos[0]?.numero)) {
      setErrorForm('Falta el WhatsApp, o está mal escrito. Con código de área, por ejemplo 11 4567-8901.');
      return;
    }

    const problemaFiscal = form.cliente ? errorFiscal(form.fiscal) : '';
    if (problemaFiscal) { setErrorForm(problemaFiscal); return; }
    const fiscal = { ...form.fiscal, nroDoc: form.fiscal.tipoDoc === 'DNI' ? form.fiscal.nroDoc : formatearCuit(form.fiscal.nroDoc) };

    const alias = form.alias.split(',').map((a) => a.trim()).filter(Boolean);
    const etiquetas = form.etiquetas;
    const roles = { proveedor: form.proveedor, cliente: form.cliente };
    const venta = form.cliente ? { vendedorId: form.vendedorId, canal: form.canal } : {};
    setGuardando(true);
    try {
      if (contacto) {
        const res = await actualizarContacto(contacto.id, {
          nombre, roles, telefonos, direccion: form.direccion, notas: form.notas, alias, etiquetas,
          ...(ubicacionValida ? { ubicacion: ubicacionValida } : {}),
          ...(form.cliente ? { fiscal } : {}), ...venta,
        });
        if (!res.ok) { setErrorForm(res.motivo); return; }
        onGuardado?.({ id: contacto.id, nombre, creado: false, roles });
      } else {
        const existente = buscarExacto(nombre);
        if (existente) {
          setErrorForm(existente.activo === false
            ? `"${existente.nombre}" ya existe pero está archivado. Buscalo en Archivados y reactivalo.`
            : `Ya existe "${existente.nombre}".`);
          return;
        }
        const creado = await crearContacto(nombre, roles);
        // Datos extra que crearContacto no recibe: se completan a continuación.
        await actualizarContacto(creado.id, { telefonos, direccion: form.direccion, notas: form.notas, alias, etiquetas, ...(ubicacionValida ? { ubicacion: ubicacionValida } : {}), ...(form.cliente ? { fiscal } : {}), ...venta });
        onGuardado?.({ id: creado.id, nombre, creado: true, roles });
      }
      onClose();
    } catch (e) {
      console.error('Error al guardar contacto:', e);
      setErrorForm('No se pudo guardar. Probá de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', backdropFilter: 'blur(2px)', zIndex: 1050 }} />
      <div style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
        width: mapaOn ? 'min(1000px, 96vw)' : 'min(520px, 95vw)', maxHeight: '90vh', background: '#fff', borderRadius: seguro ? '4px' : '16px', ...(seguro ? { borderTop: '6px solid #b7892b' } : {}),
        boxShadow: '0 24px 48px rgba(0,0,0,0.18)', zIndex: 1051, display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        <div style={{ padding: '18px 22px 14px', borderBottom: `1px solid ${C.borderSoft}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', ...(seguro ? { background: '#0f2336', borderBottom: '1px solid #0f2336' } : {}) }}>
          <div>
            <div style={{ fontSize: '0.68rem', fontWeight: 600, color: seguro ? '#c5d3e0' : C.faint, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '2px' }}>
              {contacto ? 'Editar' : 'Nuevo'}
            </div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: seguro ? '#fff' : C.text }}>
              {contacto ? (form.nombre || 'Contacto') : (titulo || 'Proveedor o cliente')}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ border: 'none', background: '#f3f4f6', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.muted }}
          >
            <IconX size={14} />
          </button>
        </div>

        <div style={{ display: 'flex', minHeight: 0, flex: 1, overflow: 'hidden' }}>
        <div style={{ padding: '18px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px', flex: 1, minWidth: 0 }}>
          <div>
            <Label>Nombre (obligatorio)</Label>
            <input
              type="text" autoFocus required aria-required="true" style={inputStyle} value={form.nombre}
              onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
              onKeyDown={(e) => e.key === 'Enter' && guardar()}
              placeholder="Ej: Tito"
            />
            {parecidos.length > 0 && (
              <div style={{ marginTop: '6px', background: 'rgba(255,209,102,0.18)', color: '#7a5000', borderRadius: '8px', padding: '6px 10px', fontSize: '0.78rem' }}>
                Se parece a: {parecidos.map((p) => p.nombre).join(', ')}. Revisá que no sea la misma persona.
              </div>
            )}
            {contacto && (
              <div style={{ marginTop: '6px', fontSize: '0.72rem', color: C.faint }}>
                Las entradas ya cargadas conservan el nombre con el que se guardaron.
              </div>
            )}
          </div>

          <div>
            <Label>Es</Label>
            <div style={{ display: 'flex', gap: '8px' }}>
              {[['proveedor', 'Proveedor'], ['cliente', 'Cliente']].map(([clave, etiqueta]) => {
                const on = form[clave];
                return (
                  <button
                    key={clave}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, [clave]: !f[clave] }))}
                    style={{
                      flex: 1, borderRadius: '8px', padding: '9px', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem',
                      border: `1px solid ${on ? C.primary : C.borderSoft}`,
                      background: on ? C.primarySoft : 'transparent',
                      color: on ? '#3a5060' : C.muted,
                    }}
                  >
                    {etiqueta}
                  </button>
                );
              })}
            </div>
            <div style={{ marginTop: '5px', fontSize: '0.72rem', color: C.faint }}>
              Puede ser las dos cosas: es una sola persona o empresa.
            </div>
          </div>

          <div>
            <Label>{telefonoObligatorio ? 'WhatsApp (obligatorio)' : 'Teléfonos (opcional)'}</Label>
            {form.telefonos.map((t, i) => (
              <div key={i} style={{ display: 'flex', gap: '6px', marginBottom: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="tel" required={telefonoObligatorio && i === 0} aria-required={telefonoObligatorio && i === 0}
                  aria-label={i === 0 ? 'Teléfono principal' : `Teléfono ${i + 1}`}
                  style={{ ...inputStyle, flex: '1 1 140px', minHeight: 44 }} value={t.numero}
                  onChange={(e) => setForm((f) => ({ ...f, telefonos: f.telefonos.map((x, j) => (j === i ? { ...x, numero: e.target.value } : x)) }))}
                  placeholder={telefonoObligatorio && i === 0 ? '11 4567-8901' : undefined}
                />
                <input
                  type="text" aria-label={`Nombre del teléfono ${i + 1} (opcional)`}
                  style={{ ...inputStyle, flex: '1 1 110px', minHeight: 44 }} value={t.nombre}
                  onChange={(e) => setForm((f) => ({ ...f, telefonos: f.telefonos.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)) }))}
                  placeholder="Nombre (Ej: Jorge)"
                />
                {i === 0 ? (
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#3a5060', minWidth: '62px', textAlign: 'center' }}>Principal</span>
                ) : (
                  <button
                    type="button" aria-label={`Hacer principal el teléfono ${i + 1}`}
                    onClick={() => setForm((f) => ({ ...f, telefonos: [f.telefonos[i], ...f.telefonos.filter((_, j) => j !== i)] }))}
                    style={{ border: '1px solid #3a5060', background: '#fff', color: '#3a5060', borderRadius: '8px', minHeight: 44, padding: '0 10px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Hacer principal
                  </button>
                )}
                {form.telefonos.length > 1 && (
                  <button
                    type="button" aria-label={`Quitar el teléfono ${i + 1}`}
                    onClick={() => setForm((f) => ({ ...f, telefonos: f.telefonos.filter((_, j) => j !== i) }))}
                    style={{ border: 'none', background: '#f3f4f6', borderRadius: '8px', minWidth: 44, minHeight: 44, cursor: 'pointer', color: C.muted }}
                  >
                    <IconX size={14} />
                  </button>
                )}
              </div>
            ))}
            <button
              type="button" onClick={() => setForm((f) => ({ ...f, telefonos: [...f.telefonos, { numero: '', nombre: '' }] }))}
              style={{ border: '1px solid #ced4da', background: 'transparent', color: '#3a5060', borderRadius: '8px', minHeight: 44, padding: '0 12px', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}
            >
              + Agregar otro teléfono
            </button>
            <div style={{ marginTop: '5px', fontSize: '0.72rem', color: C.faint }}>
              {telefonoObligatorio ? 'El principal es al que escribe el bot. ' : ''}El nombre ayuda a saber de quién es cada número. El bot también reconoce al cliente si escribe desde cualquiera de los números.
            </div>
          </div>

          <div>
            <Label>Dirección (opcional)</Label>
            <input
              type="text" style={inputStyle} value={form.direccion}
              onChange={(e) => setForm((f) => ({ ...f, direccion: e.target.value }))}
              placeholder="Calle y número, zona"
              onBlur={validarDireccion}
            />
            {CLAVE_MAPS && (
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6, fontSize: '0.76rem', color: C.muted, cursor: 'pointer' }}>
                <input type="checkbox" checked={mapaOn} onChange={(e) => setMapaOn(e.target.checked)} />
                Ver el mapa con el pin <span style={{ color: C.faint }}>(carga el mapa de Google; apagado no se carga)</span>
              </label>
            )}
            {validacion && validacion.de === form.direccion.trim() && (
              <div role="status" style={{ marginTop: 5, fontSize: '0.76rem', color: validacion.estado === 'ok' ? '#166534' : validacion.estado === 'buscando' ? C.faint : '#92400e' }}>
                {validacion.estado === 'buscando' && 'Validando con Google Maps…'}
                {validacion.estado === 'ok' && (
                  <>✓ Google la encontró: {validacion.texto}{' '}
                    {validacion.texto !== form.direccion.trim() && (
                      <button type="button" onClick={() => { setForm((f) => ({ ...f, direccion: validacion.texto })); setValidacion((v) => ({ ...v, de: validacion.texto })); }}
                        style={{ border: 'none', background: 'none', color: '#3a5060', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: 'inherit' }}>Usar esta</button>
                    )}
                  </>
                )}
                {validacion.estado === 'no' && 'Google no la encontró. Revisá cómo está escrita (podés guardarla igual).'}
                {validacion.estado === 'error' && 'No se pudo consultar Google Maps ahora. Podés guardarla igual.'}
              </div>
            )}
          </div>

          {form.cliente && (
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 200px' }}>
                <label htmlFor="ct-vendedor"><Label>Vendedor</Label></label>
                <select id="ct-vendedor" style={inputStyle} value={form.vendedorId} onChange={(e) => setForm((f) => ({ ...f, vendedorId: e.target.value }))}>
                  <option value="">Sin vendedor</option>
                  {vendedores.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                </select>
              </div>
              {!esConsumidorFinal(form) && (
                <div style={{ flex: '1 1 160px' }}>
                  <label htmlFor="ct-canal"><Label>Compra por</Label></label>
                  <select id="ct-canal" style={inputStyle} value={form.canal} onChange={(e) => setForm((f) => ({ ...f, canal: e.target.value }))}>
                    {Object.entries(CANALES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                  </select>
                </div>
              )}
            </div>
          )}

          {form.cliente && (
            <fieldset style={{ border: `1px solid ${C.borderSoft}`, borderRadius: '10px', padding: '12px', margin: 0 }}>
              <legend style={{ fontSize: '0.8rem', fontWeight: 700, color: C.text, padding: '0 6px', width: 'auto', marginBottom: 0 }}>
                Datos para facturar (opcional)
              </legend>
              <div style={{ fontSize: '0.78rem', color: C.muted, marginBottom: '10px' }}>
                Solo hacen falta si le vas a hacer factura. Se completan una vez y se usan siempre.
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ flex: '0 0 110px' }}>
                  <label htmlFor="fz-tipodoc"><Label>Documento</Label></label>
                  <select id="fz-tipodoc" style={inputStyle} value={form.fiscal.tipoDoc}
                    onChange={(e) => setForm((f) => ({ ...f, fiscal: { ...f.fiscal, tipoDoc: e.target.value } }))}>
                    {TIPOS_DOC.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div style={{ flex: '1 1 170px' }}>
                  <label htmlFor="fz-nrodoc"><Label>Número</Label></label>
                  <input id="fz-nrodoc" type="text" inputMode="numeric" style={inputStyle} value={form.fiscal.nroDoc}
                    onChange={(e) => setForm((f) => ({ ...f, fiscal: { ...f.fiscal, nroDoc: e.target.value } }))}
                    placeholder="Ej: 30-71234567-8" />
                </div>
              </div>
              <div style={{ marginTop: '8px' }}>
                <label htmlFor="fz-iva"><Label>¿Cómo paga IVA?</Label></label>
                <select id="fz-iva" style={inputStyle} value={form.fiscal.condicionIVA}
                  onChange={(e) => setForm((f) => ({ ...f, fiscal: { ...f.fiscal, condicionIVA: e.target.value } }))}>
                  {CONDICIONES_IVA.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <div style={{ marginTop: '4px', fontSize: '0.78rem', color: C.muted }}>{AYUDA_IVA[form.fiscal.condicionIVA]}</div>
              </div>
              <div style={{ marginTop: '8px' }}>
                <label htmlFor="fz-domfiscal"><Label>Domicilio fiscal</Label></label>
                <input id="fz-domfiscal" type="text" style={inputStyle} value={form.fiscal.domicilioFiscal}
                  onChange={(e) => setForm((f) => ({ ...f, fiscal: { ...f.fiscal, domicilioFiscal: e.target.value } }))}
                  placeholder="Si es el mismo que la dirección, dejalo vacío" />
              </div>
              <div style={{ marginTop: '8px' }}>
                <label htmlFor="fz-email"><Label>Email para enviar la factura</Label></label>
                <input id="fz-email" type="email" style={inputStyle} value={form.fiscal.email}
                  onChange={(e) => setForm((f) => ({ ...f, fiscal: { ...f.fiscal, email: e.target.value } }))} />
              </div>
            </fieldset>
          )}

          <div>
            <Label>Etiquetas (opcional, como hashtags)</Label>
            <EditorEtiquetas valor={form.etiquetas} onChange={(v) => setForm((f) => ({ ...f, etiquetas: v }))} sugeridas={etiquetasUsadas} inputStyle={inputStyle} />
          </div>

          <div>
            <Label>Otros nombres (opcional)</Label>
            <input
              type="text" style={inputStyle} value={form.alias}
              onChange={(e) => setForm((f) => ({ ...f, alias: e.target.value }))}
              placeholder="Separados por coma. Ej: Tito Carnes, Tito C."
            />
          </div>

          <div>
            <Label>Notas (opcional)</Label>
            <textarea
              rows={3} style={{ ...inputStyle, resize: 'vertical' }} value={form.notas}
              onChange={(e) => setForm((f) => ({ ...f, notas: e.target.value }))}
            />
          </div>

          {errorForm && (
            <div style={{ background: 'rgba(220,53,69,0.08)', color: '#8b1c26', borderRadius: '8px', padding: '8px 12px', fontSize: '0.82rem' }}>
              {errorForm}
            </div>
          )}
        </div>
        {mapaOn && (
          <div style={{ flex: '0 0 min(440px, 45%)', borderLeft: `1px solid ${C.borderSoft}`, position: 'relative', minHeight: 320 }}>
            {pin ? (
              <Suspense fallback={<div style={{ padding: 16, color: C.faint }}>Cargando el mapa…</div>}>
                <MapaGoogle
                  puntos={[{ id: 'pin', lat: pin.lat, lng: pin.lng, etiqueta: '●', titulo: 'Arrastrá el pin para ajustarlo', color: '#b7892b' }]}
                  arrastrable="pin" onPuntoMovido={(id, p) => setPinMovido({ ...p, de: direccionActual })}
                />
              </Suspense>
            ) : (
              <div style={{ padding: 16, color: C.faint, fontSize: '0.85rem' }}>
                {direccionActual ? 'El mapa aparece cuando Google encuentra la dirección (al salir del campo).' : 'Escribí la dirección para verla en el mapa.'}
              </div>
            )}
          </div>
        )}
        </div>

        <div style={{ padding: '14px 22px', borderTop: `1px solid ${C.borderSoft}`, display: 'flex', gap: '10px' }}>
          <button
            type="button" onClick={onClose}
            style={{ flex: 1, border: '1px solid #dee2e6', background: 'transparent', color: C.muted, borderRadius: '10px', padding: '10px', fontWeight: 600, cursor: 'pointer' }}
          >
            Cancelar
          </button>
          <button
            type="button" onClick={guardar} disabled={guardando || !form.nombre.trim()}
            style={{
              flex: 2, border: 'none', borderRadius: seguro ? '4px' : '10px', padding: '10px', fontWeight: 700,
              background: guardando || !form.nombre.trim() ? '#e9ecef' : (seguro ? '#0f2336' : '#3a5060'),
              color: guardando || !form.nombre.trim() ? C.faint : '#fff',
              cursor: guardando || !form.nombre.trim() ? 'not-allowed' : 'pointer',
            }}
          >
            {guardando ? 'Guardando…' : (contacto ? 'Guardar cambios' : 'Crear')}
          </button>
        </div>
      </div>
    </>
  );
};

export default ContactoFormModal;
