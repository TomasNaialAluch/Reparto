import { useEffect, useMemo, useRef, useState } from 'react';
import { nuevaBoleta } from '../../../utils/boletasVenta';
import { getLocalDateString } from '../../../utils/date';
import {
  preciosParaFicha, agregarLibre, agregarProducto, aplicarPreciosDeFicha, calcular, cambiarRenglon, faltaParaGuardar,
  quitarRenglon, renglonesParaGuardar, repetirRenglon, sumarKilos,
} from '../../../utils/armadoBoleta';
import { BuscarCliente, TarjetaCliente } from './nueva/ElegirCliente';
import FechaSelector from './nueva/FechaSelector';
import IngresarComoTexto from './nueva/IngresarComoTexto';
import ProductosDeFicha from './nueva/ProductosDeFicha';
import TablaRenglones from './nueva/TablaRenglones';
import AgregarProducto from './nueva/AgregarProducto';
import VistaPreviaBoleta from './nueva/VistaPreviaBoleta';
import AjustesBoleta from './nueva/AjustesBoleta';
import { aplicarAjustes } from '../../../utils/ajustesBoleta';
import PreciosEnFicha from './nueva/PreciosEnFicha';
import PieBoleta from './nueva/PieBoleta';
import { cuandoEs } from './nueva/formato';
import { consumidorFinalDe, NOMBRE_CONSUMIDOR_FINAL } from '../../../utils/consumidorFinal';

/**
 * Nueva boleta de venta. Este componente solo guarda el estado y reparte el trabajo:
 * la lógica de la boleta está en utils/armadoBoleta (sin pantalla, la puede usar el bot)
 * y cada parte de la ventana es un componente de nueva/.
 */
export default function NuevaBoletaForm({ clientes, cargandoClientes = false, productos, actividad = {}, onCrearCliente, inicial = null, onGuardar, onCancelar }) {
  // null = todavía no eligió cliente (o tocó "Cambiar"). En una boleta nueva, si no elige ninguno, queda a nombre de Consumidor final.
  const [clienteId, setClienteId] = useState(inicial ? (inicial.clienteId || null) : null);
  const [creado, setCreado] = useState(null); // ficha recién creada, hasta que llegue en la lista
  const [fecha, setFecha] = useState(inicial?.fecha ? String(inicial.fecha).slice(0, 10) : getLocalDateString());
  const [renglones, setRenglones] = useState(() => inicial?.renglones || []);
  const [ajustes, setAjustes] = useState(() => inicial?.ajustes || []);
  const [redondeo, setRedondeo] = useState(() => inicial?.redondeo || null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  // Los precios que la ficha no tiene se guardan salvo que se destilde; pisar uno que ya está hay que pedirlo.
  const [guardarPrecios, setGuardarPrecios] = useState({ nuevos: true, distintos: false, varios: {} });
  const [enfocar, setEnfocar] = useState(null);
  const tabla = useRef(null);

  const cliente = clienteId === null ? null
    : clientes.find((c) => c.id === clienteId) || (creado?.id === clienteId ? creado : null);
  // Sin cliente elegido, una boleta nueva se arma (y se guarda) como Consumidor final; al editar sí hay que elegir uno.
  const efectivo = cliente || (inicial?.editando ? null : consumidorFinalDe(clientes));
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const nombreDe = (id) => porId.get(id)?.descripcion || 'Producto';
  const calculo = useMemo(() => calcular(renglones), [renglones]);
  const resultado = useMemo(() => aplicarAjustes(calculo.total, ajustes, redondeo), [calculo.total, ajustes, redondeo]);
  // Al Consumidor final no se le guardan precios: es gente distinta cada vez.
  const precios = useMemo(() => preciosParaFicha(renglones, efectivo?.nombre === NOMBRE_CONSUMIDOR_FINAL ? null : efectivo), [renglones, efectivo]);
  const falta = faltaParaGuardar(renglones, efectivo, nombreDe) || resultado.problema;

  // Al sumar un producto, el cursor va a sus kilos.
  useEffect(() => {
    if (enfocar != null) { tabla.current?.enfocarKilos(enfocar); setEnfocar(null); }
  }, [enfocar, renglones]);

  const elegirCliente = (c) => {
    setClienteId(c.id);
    setError('');
    setRenglones((rs) => aplicarPreciosDeFicha(rs, c));
  };
  const crearCliente = async (nombre) => {
    try {
      const { id } = await onCrearCliente(nombre);
      setCreado({ id, nombre, roles: { cliente: true } });
      elegirCliente({ id, nombre });
    } catch (e) {
      console.error(e); setError('No se pudo crear el cliente. Probá de nuevo.');
    }
  };

  const sumar = (p) => { setRenglones((rs) => agregarProducto(rs, p.id, efectivo)); setEnfocar(renglones.length); };
  const sumarLibre = (nombre) => { setRenglones((rs) => agregarLibre(rs, nombre)); setEnfocar(renglones.length); };
  const repetir = (i) => { setRenglones((rs) => repetirRenglon(rs, i)); setEnfocar(i + 1); };

  const guardar = async () => {
    if (falta) { setError(falta); return; }
    setGuardando(true); setError('');
    try {
      // Consumidor final sin ficha todavía: se crea ahora, al guardar (y no por abrir la ventana).
      const quien = efectivo.virtual && onCrearCliente ? await onCrearCliente(NOMBRE_CONSUMIDOR_FINAL) : efectivo;
      await onGuardar(nuevaBoleta({ cliente: quien, fecha, renglones: renglonesParaGuardar(renglones, nombreDe), ajustes: resultado.items }), {
        clienteId: quien.id,
        precios: [
          ...['nuevos', 'distintos'].flatMap((k) => (guardarPrecios[k] ? precios[k] : [])),
          // Con más de un precio, solo el que se eligió (y si sigue en la boleta).
          ...precios.varios.map((p) => ({ productoId: p.productoId, precioKg: guardarPrecios.varios[p.productoId] })).filter((p, i) => precios.varios[i].precios.includes(p.precioKg)),
        ].map((p) => ({ ...p, producto: nombreDe(p.productoId) })),
      });
    } catch (e) {
      console.error(e); setError('No se pudo guardar la boleta. Probá de nuevo.'); setGuardando(false);
    }
  };

  return (
    <div className="fz-pagina nb">
      <div className="nb-intro">
        Anotá lo que le vendiste a un cliente. Queda en la lista como <b>Sin facturar</b> y después la pasás a factura.
      </div>
      {inicial?.aviso && <div className="fz-aviso nb-aviso-inicial">{inicial.aviso}</div>}

      <div className="nb-cuerpo">
        <div className="nb-izq">
          {cliente
            ? <TarjetaCliente cliente={cliente} onCambiar={() => setClienteId(null)} />
            : <BuscarCliente cargando={cargandoClientes} clientes={clientes} actividad={actividad} onElegir={elegirCliente} onCrear={onCrearCliente ? crearCliente : null} />}

          <div className="nb-fila-fecha">
            <div>
              <label htmlFor="nb-fecha" className="nb-lbl">Fecha</label>
              <FechaSelector id="nb-fecha" valor={fecha} onCambiar={setFecha} detalle={cuandoEs(fecha)} />
            </div>
          </div>

          {!cliente && <div className="nb-gris">Si no elegís ningún cliente, la boleta queda a nombre de <b>Consumidor final</b>.</div>}
          {!efectivo && renglones.length === 0 ? (
            <div className="nb-vacio">Elegí el cliente y acá aparecen sus productos con sus precios.</div>
          ) : (
            <>
              <IngresarComoTexto productos={productos} cliente={efectivo} yaEnBoleta={renglones.map((r) => r.productoId)}
                onAceptar={(nuevos) => setRenglones((rs) => sumarKilos(rs, nuevos, efectivo))} />
              {cliente && (
                <ProductosDeFicha cliente={cliente} productos={productos} elegidos={renglones.map((r) => r.productoId)} onSumar={sumar} />
              )}
              <TablaRenglones ref={tabla} renglones={renglones} calculo={calculo} nombreDe={nombreDe}
                onCambiar={(i, cambios) => setRenglones((rs) => cambiarRenglon(rs, i, cambios))} onRepetir={repetir}
                onQuitar={(i) => setRenglones((rs) => quitarRenglon(rs, i))} />
              <AgregarProducto productos={productos} cliente={efectivo} hayRenglones={renglones.length > 0} onElegir={sumar} onLibre={sumarLibre} />
              <PreciosEnFicha precios={precios} cliente={efectivo} nombreDe={nombreDe} elegido={guardarPrecios} onElegir={setGuardarPrecios} />
              {renglones.length > 0 && <AjustesBoleta ajustes={ajustes} redondeo={redondeo} resultado={resultado} onAjustes={setAjustes} onRedondeo={setRedondeo} />}
            </>
          )}
        </div>

        <VistaPreviaBoleta cliente={efectivo} fecha={fecha} renglones={renglones} calculo={calculo} nombreDe={nombreDe} resultado={resultado} />
      </div>

      <PieBoleta falta={falta} error={error} total={resultado.aPagar} guardando={guardando} onCancelar={onCancelar} onGuardar={guardar} editando={Boolean(inicial?.editando)} />
    </div>
  );
}
