// Modal para crear o editar un contacto (proveedor y/o cliente). Lo usan Proveedores y Clientes y Pedidos.
// Se monta solo mientras está abierto, así el formulario siempre arranca con los valores correctos.
// Las funciones de guardado vienen de useContactos() de la página que lo abre.
import { useMemo, useState } from 'react';
import { IconX } from './gestionSemanal/icons';
import { normalizarTelefonoAR, telefonosConNombre } from '../utils/whatsapp';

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
  telefonoObligatorio = false, // los clientes fijos reciben el mensaje por WhatsApp: sin número no hay nada que mandar
  titulo = null,
}) => {
  const [form, setForm] = useState(() => (contacto ? {
    nombre: contacto.nombre || '',
    proveedor: !!contacto.roles?.proveedor,
    cliente: !!contacto.roles?.cliente,
    telefonos: telefonosConNombre(contacto).length ? telefonosConNombre(contacto) : [{ numero: '', nombre: '' }], // el primero es el principal
    direccion: contacto.contacto?.direccion || '',
    alias: (contacto.alias || []).join(', '),
    notas: contacto.notas || '',
  } : {
    nombre: nombreInicial,
    proveedor: !!rolesIniciales.proveedor,
    cliente: !!rolesIniciales.cliente,
    telefonos: [{ numero: '', nombre: '' }],
    direccion: '',
    alias: '',
    notas: '',
  }));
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

    const alias = form.alias.split(',').map((a) => a.trim()).filter(Boolean);
    const roles = { proveedor: form.proveedor, cliente: form.cliente };
    setGuardando(true);
    try {
      if (contacto) {
        const res = await actualizarContacto(contacto.id, {
          nombre, roles, telefonos, direccion: form.direccion, notas: form.notas, alias,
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
        await actualizarContacto(creado.id, { telefonos, direccion: form.direccion, notas: form.notas, alias });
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
        width: 'min(520px, 95vw)', maxHeight: '90vh', background: '#fff', borderRadius: '16px',
        boxShadow: '0 24px 48px rgba(0,0,0,0.18)', zIndex: 1051, display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        <div style={{ padding: '18px 22px 14px', borderBottom: `1px solid ${C.borderSoft}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '0.68rem', fontWeight: 600, color: C.faint, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '2px' }}>
              {contacto ? 'Editar' : 'Nuevo'}
            </div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: C.text }}>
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

        <div style={{ padding: '18px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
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
            />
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
              flex: 2, border: 'none', borderRadius: '10px', padding: '10px', fontWeight: 700,
              background: guardando || !form.nombre.trim() ? '#e9ecef' : '#3a5060',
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
