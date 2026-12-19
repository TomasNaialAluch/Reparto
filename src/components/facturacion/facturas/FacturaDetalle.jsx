import { useState } from 'react';
import { formatCurrency, roundUpToThousand } from '../../../utils/money';
import { formatearComprobante } from '../constants';
import { IconReceipt, IconPrinter, IconRefresh } from '../../gestionSemanal/icons';
import FacturaPrintDocument from './FacturaPrintDocument';

const th = {
  textAlign: 'left', padding: '8px 10px', fontSize: '0.8rem', fontWeight: 600,
  color: '#3e4c59', textTransform: 'uppercase', letterSpacing: '0.05em',
  background: '#eef2f6', borderBottom: '2px solid #0f2336', whiteSpace: 'nowrap',
};

const td = {
  padding: '9px 10px', fontSize: '0.9rem', color: '#14212b',
  borderBottom: '1px solid #d9e0e6', whiteSpace: 'nowrap',
};

export default function FacturaDetalle({ factura, onAnular }) {
  const [showPrint, setShowPrint] = useState(false);
  const [redondear, setRedondear] = useState(false);

  const totalRedondeado = roundUpToThousand(factura.total);
  const redondeoDiff = totalRedondeado - factura.total;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ display: 'flex', color: '#0f2336' }}><IconReceipt size={20} /></span>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#14212b' }}>{formatearComprobante(factura.tipo, factura.numero)}</div>
            <div style={{ fontSize: '0.8rem', color: '#3e4c59' }}>{factura.clienteNombre} · {new Date(factura.fecha).toLocaleDateString('es-AR')}</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
          <button
            onClick={() => setShowPrint(true)}
            title="Imprimir"
            className="d-inline-flex align-items-center justify-content-center"
            style={{ border: '1px solid #7b8794', borderRadius: '4px', padding: '7px 12px', background: 'transparent', color: '#3e4c59', fontSize: '0.9rem', cursor: 'pointer', transition: 'all 0.15s' }}
          >
            <IconPrinter size={13} />
          </button>
          {!factura.anulada && onAnular && (
            <button onClick={onAnular}
              className="d-inline-flex align-items-center gap-2"
              style={{ border: '1px solid #b42318', borderRadius: '4px', padding: '7px 14px', background: '#fff', color: '#b42318', fontWeight: 700, fontSize: '0.9rem', cursor: 'pointer', whiteSpace: 'nowrap' }}>
              Anular factura…
            </button>
          )}
        </div>
      </div>

      {factura.anulada && (
        <div role="status" style={{ background: '#fdecea', borderLeft: '4px solid #b42318', padding: '10px 12px', marginBottom: '14px', color: '#7a1b13', fontSize: '0.9rem' }}>
          <strong>FACTURA ANULADA</strong> el {new Date(factura.anulada.fecha).toLocaleDateString('es-AR')} por {factura.anulada.usuario}.
          Nota de crédito N° {String(factura.anulada.numero).padStart(8, '0')}. Motivo: {factura.anulada.motivo}
        </div>
      )}

      <div style={{ border: '1px solid #c3ccd5', borderRadius: '4px', overflow: 'hidden', marginBottom: '14px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f5f7fa' }}>
            <tr>
              <th style={th}>Cant.</th>
              <th style={th}>Código</th>
              <th style={th}>Descripción</th>
              <th style={{ ...th, textAlign: 'right' }}>Pr. Unit.</th>
              <th style={{ ...th, textAlign: 'right' }}>Pr. Total</th>
            </tr>
          </thead>
          <tbody>
            {factura.items.map((item, i) => (
              <tr key={i}>
                <td style={td}>{item.cantidad}</td>
                <td style={td}>{item.codigo || '—'}</td>
                <td style={{ ...td, fontWeight: 600 }}>{item.descripcion}</td>
                <td style={{ ...td, textAlign: 'right' }}>{formatCurrency(item.precioUnit)}</td>
                <td style={{ ...td, textAlign: 'right' }}>{formatCurrency(item.prTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '14px' }}>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '0.9rem', color: '#3e4c59' }}>Subtotal: {formatCurrency(factura.subtotal)}</div>
          <div style={{ fontSize: '0.9rem', color: '#3e4c59' }}>IVA ({factura.ivaPct}%): {formatCurrency(factura.total - factura.subtotal)}</div>
          {redondear && (
            <div style={{ fontSize: '0.9rem', color: '#3e4c59' }}>Redondeo: +{formatCurrency(redondeoDiff)}</div>
          )}
        </div>
      </div>

      <div style={{
        background: '#f5f7fa', borderRadius: '4px', padding: '12px 16px',
        borderLeft: '3px solid #0f2336', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        gap: '10px', flexWrap: 'wrap', marginBottom: '10px',
      }}>
        <span style={{ fontSize: '0.9rem', color: '#3e4c59', fontWeight: 600 }}>
          {redondear ? 'Total a cobrar (redondeado)' : 'Total'}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontWeight: 700, fontSize: '1.05rem', color: '#14212b' }}>
            {formatCurrency(redondear ? totalRedondeado : factura.total)}
          </span>
          <button
            onClick={() => setRedondear(r => !r)}
            title={redondear ? 'Quitar redondeo (imprimir el total exacto)' : 'Redondear al millar para cobrar sin necesitar cambio chico'}
            className="d-inline-flex align-items-center gap-2"
            style={{
              border: '1px solid ' + (redondear ? '#0f2336' : '#7b8794'), borderRadius: '4px', padding: '6px 12px',
              background: redondear ? '#0f2336' : 'transparent', color: redondear ? 'white' : '#3e4c59',
              fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer', whiteSpace: 'nowrap', transition: 'all 0.15s',
            }}
          >
            <IconRefresh size={12} /> {redondear ? 'Redondeado' : 'Redondear'}
          </button>
        </div>
      </div>

      {redondear && (
        <div style={{ fontSize: '0.8rem', color: '#3e4c59', textAlign: 'right', marginBottom: '14px' }}>
          Total exacto: {formatCurrency(factura.total)} — el redondeo solo afecta lo impreso, no queda guardado en la factura.
        </div>
      )}

      {showPrint && (
        <FacturaPrintDocument
          data={{
            ...factura,
            numeroFormateado: formatearComprobante(factura.tipo, factura.numero),
            totalImpreso: redondear ? totalRedondeado : factura.total,
            redondeoAplicado: redondear ? redondeoDiff : 0,
          }}
          onClose={() => setShowPrint(false)}
        />
      )}
    </div>
  );
}
