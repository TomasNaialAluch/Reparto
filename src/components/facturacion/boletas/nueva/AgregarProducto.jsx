import { useMemo, useState } from 'react';
import { precioKgDe } from '../../../../utils/datosFiscales';
import { buscarProductos } from '../../../../utils/buscarClientes';
import Buscador from '../Buscador';
import Marcado from './Marcado';
import { miles } from './formato';

/** Buscador para sumar cualquier producto del catálogo (dice si tiene precio en la ficha del cliente). */
export default function AgregarProducto({ productos, cliente, hayRenglones, onElegir }) {
  const [texto, setTexto] = useState('');
  const resultados = useMemo(() => buscarProductos(productos, texto), [productos, texto]);
  return (
    <div className="nb-otro">
      <Buscador
        placeholder={hayRenglones ? '+ Agregar otro producto: escribí para buscar' : '+ Agregar un producto: escribí para buscar'}
        texto={texto}
        onTexto={setTexto}
        abiertoSinTexto={false}
        resultados={resultados}
        vacio="Ningún producto coincide."
        onElegir={(p) => { setTexto(''); onElegir(p); }}
        renderItem={(p) => {
          const precio = cliente ? precioKgDe(cliente, p.id) : null;
          return (
            <>
              <span className="nb-item-datos"><span className="nb-item-nombre"><Marcado texto={p.descripcion} q={texto} /></span></span>
              <span className="nb-item-der">{precio != null ? `$${miles(precio)} en su ficha` : 'sin precio en su ficha'}</span>
            </>
          );
        }}
      />
    </div>
  );
}
