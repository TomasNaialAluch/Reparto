import React, { useState } from 'react';
import './BarraMotor.css';

// Lo que se muestra hasta que llega la respuesta del servidor.
const MOTORES_BASE = [
  { id: 'rapido', nombre: 'Rápido', detalle: 'Barato y ágil, para lo de todos los días.' },
  { id: 'capaz', nombre: 'Más capaz', detalle: 'Para preguntas difíciles. Tarda y cuesta más.' },
];

const dolares = (n) => {
  if (n > 0 && n < 0.01) return 'menos de US$ 0,01';
  return `US$ ${n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const miles = (n) => n.toLocaleString('es-AR');

// Selector de motor y gasto del mes del asistente.
const BarraMotor = ({ motor, onElegir, resumen }) => {
  const [detalle, setDetalle] = useState(false);
  const motores = resumen?.motores || MOTORES_BASE;
  const elegido = motores.find((m) => m.id === motor) || motores[0];

  return (
    <div className="barra-motor">
      <div className="barra-motor__opciones" role="radiogroup" aria-label="Motor del asistente">
        {motores.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={m.id === elegido.id} onClick={() => onElegir(m.id)}>
            {m.nombre}
          </button>
        ))}
      </div>
      <p className="barra-motor__detalle">{elegido.detalle}</p>

      <button type="button" className="barra-motor__gasto" aria-expanded={detalle} onClick={() => setDetalle((v) => !v)}>
        {resumen ? (
          <span>
            Este mes: <b>{dolares(resumen.usd)}</b> · a fin de mes: <b>{dolares(resumen.usdFinDeMes)}</b>
          </span>
        ) : (
          <span>Gasto del mes: todavía sin datos</span>
        )}
        <span aria-hidden="true">{detalle ? '▲' : '▼'}</span>
      </button>

      {detalle && resumen && (
        <div className="barra-motor__tabla">
          <table>
            <thead>
              <tr>
                <th>Motor</th>
                <th>Consultas</th>
                <th>Tokens entrada</th>
                <th>Tokens salida</th>
                <th>Gasto</th>
              </tr>
            </thead>
            <tbody>
              {motores.map((m) => {
                const f = resumen.porMotor[m.id] || { consultas: 0, entrada: 0, salida: 0, usd: 0 };
                return (
                  <tr key={m.id}>
                    <td>{m.nombre}</td>
                    <td>{miles(f.consultas)}</td>
                    <td>{miles(f.entrada)}</td>
                    <td>{miles(f.salida)}</td>
                    <td>{dolares(f.usd)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p>
            Es una estimación de todo el equipo, solo del asistente: no incluye el bot de WhatsApp, impuestos ni otros
            servicios. La factura real la da Google.
          </p>
        </div>
      )}
    </div>
  );
};

export default BarraMotor;
