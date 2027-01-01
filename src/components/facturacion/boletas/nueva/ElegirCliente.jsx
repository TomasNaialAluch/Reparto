import { useMemo, useState } from 'react';
import { fiscalDeContacto, formatearCuit } from '../../../../utils/datosFiscales';
import { useVendedores } from '../../../../hooks/useVendedores';
import EtiquetaVendedor from '../../../contactos/EtiquetaVendedor';
import { buscarClientes, contarCoincidencias } from '../../../../utils/buscarClientes';
import Buscador from '../Buscador';
import Marcado from './Marcado';
import { condicionTexto, haceCuanto, iniciales, miles, preciosEnFicha } from './formato';

/** Tarjeta del cliente elegido, con su condición de IVA, CUIT y cuántos precios tiene en la ficha. */
export function TarjetaCliente({ cliente, onCambiar }) {
  const fiscal = fiscalDeContacto(cliente);
  const n = preciosEnFicha(cliente);
  return (
    <>
      <div className="nb-lbl">Cliente</div>
      <div className="nb-cliente">
        <div className="nb-av" aria-hidden="true">{iniciales(cliente.nombre)}</div>
        <div className="nb-cliente-datos">
          <div className="nb-cliente-nombre">{cliente.nombre}</div>
          <div className="nb-cliente-sub">
            {condicionTexto(fiscal.condicionIVA)}
            {fiscal.nroDoc ? ` · ${fiscal.tipoDoc} ${formatearCuit(fiscal.nroDoc)}` : ''}
            {' · '}
            <span className={n ? 'nb-tag nb-tag--ok' : 'nb-tag nb-tag--falta'}>{n ? `${n} precios en su ficha` : 'sin precios en su ficha'}</span>
          </div>
        </div>
        <button type="button" className="nb-link" onClick={onCambiar}>Cambiar</button>
      </div>
    </>
  );
}

/** Un resultado del buscador de clientes. */
const FilaCliente = ({ cliente, q, ultima, vendedor }) => {
  const f = fiscalDeContacto(cliente);
  const n = preciosEnFicha(cliente);
  return (
    <>
      <span className="nb-av nb-av--chico" aria-hidden="true">{iniciales(cliente.nombre)}</span>
      <span className="nb-item-datos">
        <span className="nb-item-nombre"><Marcado texto={cliente.nombre} q={q} />{vendedor && <>{' '}<EtiquetaVendedor vendedor={vendedor} titulo="Vendedor" /></>}</span>
        <span className="nb-item-sub">{f.nroDoc ? `${f.tipoDoc} ${formatearCuit(f.nroDoc)}` : 'Sin CUIT'} · {condicionTexto(f.condicionIVA)}{(cliente.etiquetas || []).map((t) => <span key={t} className="nb-tag" style={{ marginLeft: 6 }}>#{t}</span>)}</span>
      </span>
      <span className="nb-item-der">{haceCuanto(ultima)}<br />{n ? `${n} precios` : 'sin precios'}</span>
    </>
  );
};

/** Buscador de clientes: por nombre, CUIT o teléfono; sirve con miles de fichas. Crea el cliente si no existe. */
export function BuscarCliente({ clientes, actividad, cargando = false, onElegir, onCrear }) {
  const [texto, setTexto] = useState('');
  const { vendedorDe } = useVendedores();
  const resultados = useMemo(() => buscarClientes(clientes, texto, actividad, 20), [clientes, texto, actividad]);
  const total = useMemo(() => contarCoincidencias(clientes, texto), [clientes, texto]);
  const hayTexto = Boolean(texto.trim());
  return (
    <>
      <Buscador
        etiqueta="Cliente"
        placeholder="Escribí el nombre, etiqueta, CUIT o teléfono"
        ayuda={cargando ? 'Bajando clientes…' : `${miles(clientes.length)} clientes`}
        autoFocus
        texto={texto}
        onTexto={setTexto}
        resultados={resultados}
        encabezado={hayTexto
          ? `Coinciden · ${miles(resultados.length)} de ${miles(total)}${total > resultados.length ? ' (seguí escribiendo para achicar)' : ''}`
          : 'Los que más compran'}
        vacio={cargando ? 'Bajando la lista de clientes…' : hayTexto ? 'Ningún cliente coincide.' : 'Escribí para buscar.'}
        onElegir={(c) => { setTexto(''); onElegir(c); }}
        extra={onCrear && !cargando && texto.trim().length >= 2
          ? { texto: <>+ Crear cliente nuevo “{texto.trim()}”</>, onElegir: () => onCrear(texto.trim()) } : null}
        renderItem={(c) => <FilaCliente cliente={c} q={texto} ultima={actividad[c.id]?.ultima} vendedor={vendedorDe(c.vendedorId)} />}
      />
      <div className="nb-teclas"><kbd>↑</kbd> <kbd>↓</kbd> para moverte · <kbd>Enter</kbd> para elegir</div>
    </>
  );
}
