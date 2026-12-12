// La lista del grupo: agregar clientes con su WhatsApp, elegir martes o viernes, pausar y sacar.
import { useState } from 'react';
import { normalizarTelefonoAR } from '../../../utils/whatsapp';
import { nombreDia } from '../../../utils/clientesFijos';
import { chip, input, ETIQUETAS } from '../estilos';
import { BotonGhost, BotonPrimario } from '../ui';
import { COLORES } from '../colores';

const DIAS_REPARTO = [2, 5];

const Agregar = ({ contactos, miembros, onAgregar }) => {
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [saludo, setSaludo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  // Si el nombre ya es un contacto, se muestra su número para no escribirlo de nuevo.
  const elegirNombre = (valor) => {
    setNombre(valor);
    const conocido = contactos.find((c) => c.nombre === valor);
    if (conocido?.contacto?.telefono) setTelefono(conocido.contacto.telefono);
  };

  const agregar = async (e) => {
    e.preventDefault();
    const numero = normalizarTelefonoAR(telefono);
    if (!nombre.trim()) { setError('Escribí el nombre.'); return; }
    if (!numero) { setError('Revisá el WhatsApp. Con código de área, por ejemplo 11 4567-8901.'); return; }
    // El bot reconoce al cliente por el número: no puede estar en dos fichas.
    const otro = contactos.find((c) => c.nombre.toLowerCase() !== nombre.trim().toLowerCase()
      && normalizarTelefonoAR(c.contacto?.telefono) === numero);
    if (otro) { setError(`Ese número ya está cargado en "${otro.nombre}".`); return; }
    setGuardando(true);
    setError('');
    try {
      await onAgregar(nombre, telefono, saludo.trim());
      setSaludo('');
      setNombre('');
      setTelefono('');
    } catch (err) {
      console.error(err);
      setError('No se pudo agregar. Probá de nuevo.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={agregar} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <input
        aria-label="Nombre del cliente" placeholder="Nombre del cliente" list="fijos-contactos"
        style={{ ...input, flex: '2 1 180px' }} value={nombre} onChange={(e) => elegirNombre(e.target.value)}
      />
      <datalist id="fijos-contactos">
        {contactos.filter((c) => !miembros.some((m) => m.id === c.id)).map((c) => <option key={c.id} value={c.nombre} />)}
      </datalist>
      <input
        aria-label="WhatsApp" type="tel" placeholder="WhatsApp: 11 4567-8901"
        style={{ ...input, flex: '1 1 160px' }} value={telefono} onChange={(e) => setTelefono(e.target.value)}
      />
      <input
        aria-label="Nombre para el saludo" placeholder="Nombre para el saludo (ej. Jorge)"
        style={{ ...input, flex: '1 1 200px' }} value={saludo} onChange={(e) => setSaludo(e.target.value)}
      />
      <BotonPrimario disabled={guardando} style={{ flex: '0 0 auto' }} onClick={agregar}>Agregar a la lista</BotonPrimario>
      <button type="submit" hidden aria-hidden="true" />
      {error && <div role="alert" style={{ color: '#991b1b', fontSize: '0.83rem', fontWeight: 600, width: '100%' }}>{error}</div>}
    </form>
  );
};

// Cómo lo llama el mensaje: "Hola Jorge". Vacío, usa el nombre de la lista.
const Saludo = ({ miembro, onCambiar }) => {
  const [valor, setValor] = useState(null);
  const guardar = () => {
    if (valor !== null && valor.trim() !== (miembro.saludo || '')) onCambiar(miembro.id, { saludo: valor.trim() });
    setValor(null);
  };
  return (
    <label style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', margin: '4px 0 0', fontSize: '0.8rem', color: COLORES.muted }}>
      Nombre para el saludo
      <input
        style={{ ...input, fontSize: '0.82rem', padding: '3px 8px', width: 160 }} placeholder={miembro.nombre}
        value={valor ?? miembro.saludo ?? ''} onChange={(e) => setValor(e.target.value)} onBlur={guardar}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
    </label>
  );
};

const Fila = ({ miembro, onCambiar, onTelefono, onQuitar }) => {
  const [editando, setEditando] = useState(false);
  const [telefono, setTelefono] = useState('');
  const [confirma, setConfirma] = useState(false);
  const pausado = miembro.activo === false;
  const numero = normalizarTelefonoAR(miembro.telefono);

  const alternar = (dia) => {
    const dias = miembro.dias.includes(dia) ? miembro.dias.filter((d) => d !== dia) : [...miembro.dias, dia];
    if (dias.length > 0) onCambiar(miembro.id, { dias }); // sin ningún día se saca o se pausa
  };

  return (
    <div className="pedidos-fila" style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 0', borderBottom: `1px solid ${COLORES.divisor}` }}>
      <div style={{ flex: '1 1 180px', minWidth: 0, opacity: pausado ? 0.55 : 1 }}>
        <div style={{ fontWeight: 700, color: COLORES.texto }}>{miembro.nombre}</div>
        {editando ? (
          <form
            onSubmit={(e) => { e.preventDefault(); if (normalizarTelefonoAR(telefono)) { onTelefono(miembro.id, telefono); setEditando(false); } }}
            style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}
          >
            <input autoFocus aria-label="WhatsApp" type="tel" style={input} value={telefono} onChange={(e) => setTelefono(e.target.value)} />
            <button type="submit" style={chip(true)}>Guardar</button>
          </form>
        ) : (
          <button
            type="button" onClick={() => { setTelefono(miembro.telefono); setEditando(true); }}
            style={{ border: 'none', background: 'none', padding: 0, fontSize: '0.8rem', color: numero ? COLORES.muted : '#991b1b' }}
          >
            {numero ? miembro.telefono : 'Falta un WhatsApp válido'} · cambiar
          </button>
        )}
        <Saludo miembro={miembro} onCambiar={onCambiar} />
        {miembro.baja && <span style={{ ...ETIQUETAS.aviso, marginLeft: 6 }}>pidió no recibir</span>}
      </div>
      <div style={{ display: 'flex', gap: 6 }} role="group" aria-label={`Repartos de ${miembro.nombre}`}>
        {DIAS_REPARTO.map((dia) => (
          <button key={dia} type="button" aria-pressed={miembro.dias.includes(dia)} style={chip(miembro.dias.includes(dia))} onClick={() => alternar(dia)}>
            {nombreDia(dia)}
          </button>
        ))}
      </div>
      <BotonGhost onClick={() => onCambiar(miembro.id, { activo: pausado, baja: false })}>{pausado ? 'Reactivar' : 'Pausar'}</BotonGhost>
      {confirma ? (
        <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: '0.8rem' }}>
          ¿Sacar?
          <BotonGhost onClick={() => onQuitar(miembro.id)} color="#8b1c26" borde="#dc3545">Sí</BotonGhost>
          <BotonGhost onClick={() => setConfirma(false)}>No</BotonGhost>
        </span>
      ) : (
        <BotonGhost onClick={() => setConfirma(true)}>Sacar</BotonGhost>
      )}
    </div>
  );
};

const ListaFijos = ({ contactos, miembros, onAgregar, onCambiar, onTelefono, onQuitar }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
    <Agregar contactos={contactos} miembros={miembros} onAgregar={onAgregar} />
    <div>
      {miembros.map((m) => <Fila key={m.id} miembro={m} onCambiar={onCambiar} onTelefono={onTelefono} onQuitar={onQuitar} />)}
    </div>
  </div>
);

export default ListaFijos;
