// Estilos CSS para animaciones suaves
export const styles = `
  .card-transition {
    transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  }
  
  .card-expand {
    animation: expandCard 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  }
  
  .card-shrink {
    animation: shrinkCard 0.4s cubic-bezier(0.4, 0, 0.2, 1);
  }
  
  @keyframes expandCard {
    from {
      opacity: 0.7;
      transform: scale(0.95);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }
  
  @keyframes shrinkCard {
    from {
      opacity: 1;
      transform: scale(1);
    }
    to {
      opacity: 0.7;
      transform: scale(0.95);
    }
  }
  
  .fade-in {
    animation: fadeIn 0.3s ease-in-out;
  }
  
  @keyframes fadeIn {
    from {
      opacity: 0;
      transform: translateY(-10px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  
  .smooth-hover {
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }
  
  .smooth-hover:hover {
    transform: translateY(-2px);
    box-shadow: none;
  }
  
  .btn {
    transition: all 0.2s ease;
  }
  
  .btn:hover {
    transform: scale(1.05);
  }
  
  .btn:active {
    transform: scale(0.98);
  }
  
  .form-control, .form-select {
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
  }
  
  .form-control:focus, .form-select:focus {
    box-shadow: 0 0 0 0.2rem rgba(13, 110, 253, 0.15);
  }
  
  .input-group {
    transition: all 0.2s ease;
  }
  
  .nav-tabs .nav-link {
    transition: all 0.2s ease;
  }
  
  .card-body {
    transition: padding 0.3s ease;
  }

  /* =========================================================
     Capa de reskin NEWLOOK — scopeada a .gs-content
     Moderniza los componentes Bootstrap legacy de los tabs
     (Mercadería, Embutidos, Empleados, Gastos, Clientes,
     Pagos Proveedores) sin tocar su markup ni su lógica.
     Tokens: ver README-NEWLOOK.md (Steel Blue #0f2336).
     ========================================================= */

  /* Cards: borde visible pero suave, sin sombra, esquinas suaves */
  .gs-content .card {
    border: 1px solid #d3d9de;
    border-radius: 4px;
    box-shadow: none;
    overflow: hidden;
  }
  .gs-content .card:hover { box-shadow: none; }

  /* Bordes de color completos -> acento izquierdo (regla NEWLOOK) */
  .gs-content .card.border-primary   { border: 1px solid #d3d9de !important; border-left: 3px solid #0f2336 !important; }
  .gs-content .card.border-success   { border: 1px solid #d3d9de !important; border-left: 3px solid #0f2336 !important; }
  .gs-content .card.border-danger    { border: 1px solid #d3d9de !important; border-left: 3px solid #dc3545 !important; }
  .gs-content .card.border-warning   { border: 1px solid #d3d9de !important; border-left: 3px solid #b7892b !important; }
  .gs-content .card.border-secondary { border: 1px solid #d3d9de !important; }

  /* Headers de card: estilo "eyebrow / overline" (kicker).
     Label en mayúsculas, tracking amplio, color de marca tenue.
     Sin barra de acento (era repetitiva con el patrón de cards). */
  .gs-content .card-header {
    background: #0f2336 !important;
    color: #fff !important;
    border-bottom: 2px solid #b7892b;
    border-left: none !important;
    border-radius: 0 !important;
    padding: 11px 16px;
  }
  .gs-content .card-header h5,
  .gs-content .card-header h6 {
    color: #fff !important;
    font-size: 0.7rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.09em;
    margin: 0;
  }
  /* Íconos del header proporcionales al label pequeño */
  .gs-content .card-header h5 svg,
  .gs-content .card-header h6 svg {
    width: 13px !important;
    height: 13px !important;
    opacity: 0.85;
  }

  /* Botones: rebranding al acero + flatten del hover */
  .gs-content .btn { border-radius: 4px; font-weight: 600; }
  .gs-content .btn:hover { transform: none; }
  .gs-content .btn:active { transform: translateY(0); }
  .gs-content .btn-primary {
    background: #0f2336; border-color: #0f2336; color: #fff;
  }
  .gs-content .btn-primary:hover { background: #1b3a56; border-color: #1b3a56; }
  .gs-content .btn-outline-primary { color: #243b53; border-color: #0f2336; }
  .gs-content .btn-outline-primary:hover { background: #0f2336; border-color: #0f2336; color: #fff; }
  .gs-content .btn-success { background: #0f2336; border-color: #0f2336; color: #fff; }
  .gs-content .btn-success:hover { background: #1b3a56; border-color: #1b3a56; }
  .gs-content .btn-warning { background: #f6ecd6; border-color: #e3c27a; color: #6b4200; }
  .gs-content .btn-warning:hover { background: #efe0bc; border-color: #e3c27a; color: #6b4200; }
  .gs-content .btn-outline-secondary { color: #6c757d; border-color: #dee2e6; }
  .gs-content .btn-lg { font-size: 0.95rem; padding: 10px 18px; }

  /* Badges sólidos -> pills suaves (regla NEWLOOK, 8-25% opacidad) */
  .gs-content .badge.bg-primary   { background: rgba(15, 35, 54,0.15) !important; color: #243b53 !important; font-weight: 600; }
  .gs-content .badge.bg-secondary { background: #eef1f3 !important; color: #6c757d !important; font-weight: 600; }
  .gs-content .badge.bg-danger    { background: rgba(220,53,69,0.12) !important; color: #8b1c26 !important; font-weight: 600; }
  .gs-content .badge.bg-success   { background: rgba(46, 125, 79,0.12) !important; color: #1a5c2a !important; font-weight: 600; }
  .gs-content .badge.bg-warning   { background: rgba(183, 137, 43,0.25) !important; color: #856404 !important; font-weight: 600; }
  .gs-content .badge.bg-info      { background: rgba(15, 35, 54,0.15) !important; color: #243b53 !important; font-weight: 600; }
  .gs-content .card-header .badge.bg-warning { background: #e8c277 !important; color: #5a3d00 !important; }
  .gs-content .badge { border-radius: 3px; padding: 3px 10px; }

  /* Texto de acento -> acero */
  .gs-content .text-primary { color: #243b53 !important; }
  .gs-content .text-info { color: #5a7585 !important; }

  /* Tablas limpias: sin bordes duros, header uppercase gris */
  .gs-content .table { font-size: 0.85rem; }
  .gs-content .table-bordered,
  .gs-content .table-bordered th,
  .gs-content .table-bordered td { border: none; }
  .gs-content .table th, .gs-content .table td {
    border-top: none;
    border-bottom: 1px solid #e1e5e9;
    vertical-align: middle;
  }
  .gs-content .table thead th,
  .gs-content .table thead.table-light th {
    background: transparent;
    color: #9ca3af;
    font-size: 0.66rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    border-bottom: 1px solid #d3d9de;
  }

  /* Alerts -> cajas suaves redondeadas sin borde */
  .gs-content .alert { border: none; border-radius: 4px; }
  .gs-content .alert-info    { background: rgba(15, 35, 54,0.10); color: #243b53; }
  .gs-content .alert-success { background: rgba(46, 125, 79,0.10);  color: #1a5c2a; }
  .gs-content .alert-danger  { background: rgba(220,53,69,0.10);  color: #8b1c26; }
  .gs-content .alert-warning { background: rgba(183, 137, 43,0.15); color: #856404; }

  /* Inputs: borde visible + foco con color de marca */
  .gs-content .form-control,
  .gs-content .form-select { border-radius: 4px; border-color: #ccd3d9; }
  .gs-content .input-group-text { border-color: #ccd3d9; background: #eef1f3; color: #5a6b76; }
  .gs-content .form-control:focus,
  .gs-content .form-select:focus {
    border-color: #0f2336;
    box-shadow: 0 0 0 0.2rem rgba(15, 35, 54,0.15);
  }
  .gs-content .form-control-lg,
  .gs-content .form-select-lg { font-size: 0.95rem; }
  .gs-content .form-label.fw-bold {
    font-size: 0.7rem;
    font-weight: 600 !important;
    color: #6c757d;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  /* Checkboxes con color de marca */
  .gs-content .form-check-input:checked {
    background-color: #0f2336;
    border-color: #0f2336;
  }
  .gs-content .form-check-input:focus {
    border-color: #0f2336;
    box-shadow: 0 0 0 0.2rem rgba(15, 35, 54,0.15);
  }

  /* Separadores visibles pero suaves */
  .gs-content hr { border-color: #dde2e6; opacity: 1; }
  .gs-content .border-bottom { border-color: #dde2e6 !important; }
  .gs-content .border-top { border-color: #dde2e6 !important; }
  .gs-content .border { border-color: #d3d9de !important; }

  /* Divisor entre grupos de proveedor (Pagos Proveedores) */
  .gs-content .gs-prov-group:not(:last-child) {
    border-bottom: 1px solid #d3d9de;
    padding-bottom: 16px;
    margin-bottom: 18px !important;
  }

  /* =========================================================
     Borde verde giratorio — marca info "siempre a la vista"
     (ej. Totales Semanales). Conic-gradient verde rotando
     alrededor del perímetro, mismo lenguaje que el status
     de Firebase conectado pero recorriendo toda la card.
     ========================================================= */
  .gs-totales-glow {
    position: relative;
    border-radius: 4px;
    padding: 2.5px;            /* grosor del borde animado */
    overflow: hidden;
    isolation: isolate;
    box-shadow: 0 2px 14px rgba(46, 125, 79,0.16);
  }
  .gs-totales-glow::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 50%;
    width: 230%;
    height: 230%;
    transform: translate(-50%, -50%);
    background: conic-gradient(
      from 0deg,
      #1f8a3a 0deg,
      #b7892b 170deg,
      #8ff0ab 300deg,
      #b7892b 340deg,
      #1f8a3a 360deg
    );
    animation: gsTotalesSpin 3.2s linear infinite;
    z-index: -1;
  }
  .gs-totales-glow > .card {
    margin: 0 !important;
    border: none !important;
    border-radius: 0 !important;
    position: relative;
    z-index: 1;
  }
  .gs-totales-glow .card-header { border-left: none !important; }

  @keyframes gsTotalesSpin {
    to { transform: translate(-50%, -50%) rotate(360deg); }
  }

  @media (prefers-reduced-motion: reduce) {
    .gs-totales-glow::before { animation: none; }
  }

  /* ===== Cortes en filas (formulario de carga y edición de entradas) =====
     Una fila por corte: el nombre ocupa lo que sobra y kg / $/kg tienen ancho propio.
     Se adapta al ANCHO DEL CONTENEDOR (no de la pantalla): en tablet, con la columna
     angosta, y en celular, los campos pasan debajo del nombre en vez de aplastarse. */
  .gs-cortes-lista { container-type: inline-size; }
  .gs-cortes-head,
  .gs-corte-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 104px 120px;
    column-gap: 8px;
    align-items: center;
  }
  .gs-cortes-lista.gs-cortes-edicion .gs-cortes-head,
  .gs-cortes-lista.gs-cortes-edicion .gs-corte-row {
    grid-template-columns: minmax(0, 1fr) 104px 120px 28px;
  }
  .gs-cortes-head {
    padding: 0 0 4px;
    font-size: 0.66rem;
    font-weight: 600;
    color: #9ca3af;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    border-bottom: 1px solid #d3d9de;
  }
  .gs-corte-row {
    padding: 7px 0;
    border-bottom: 1px solid #eef1f3;
  }
  .gs-corte-nombre {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
    font-size: 0.88rem;
    color: #212529;
  }
  .gs-corte-nombre > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gs-corte-etiqueta {
    display: none;
    margin: 0 0 2px;
    font-size: 0.64rem;
    font-weight: 600;
    color: #9ca3af;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .gs-corte-campo input { text-align: right; }
  .gs-corte-aviso {
    grid-column: 1 / -1;
    margin-top: 3px;
    color: #dc3545;
    font-size: 0.7rem;
    font-weight: 600;
    line-height: 1.2;
  }
  .gs-corte-quitar {
    border: none;
    background: transparent;
    color: #dc3545;
    cursor: pointer;
    padding: 2px;
    display: flex;
    line-height: 1;
  }
  /* Contenedor angosto (celular o columna chica): nombre arriba, campos debajo */
  @container (max-width: 340px) {
    .gs-cortes-head { display: none; }
    .gs-corte-row,
    .gs-cortes-lista.gs-cortes-edicion .gs-corte-row {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      row-gap: 6px;
    }
    .gs-corte-nombre { grid-column: 1 / -1; }
    .gs-corte-etiqueta { display: block; }
    .gs-cortes-lista.gs-cortes-edicion .gs-corte-quitar-celda { grid-column: 1 / -1; justify-self: end; }
  }

  .gs-cortes-otros {
    margin-top: 10px;
    padding: 6px 0 2px;
    font-size: 0.66rem;
    font-weight: 600;
    color: #0f2336;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    border-top: 2px solid #d3d9de;
  }
  .gs-cortes-mas {
    margin-top: 10px;
    width: 100%;
    border: 1px solid #c9d3da;
    background: transparent;
    color: #0f2336;
    border-radius: 4px;
    padding: 8px;
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
  }
  .gs-cortes-mas:hover { background: #f4f7f9; }

  /* Botón flotante: aparece solo cuando el botón grande "Agregar Entrada" no se ve en pantalla */
  .gs-agregar-flotante {
    position: fixed;
    right: 16px;
    /* arriba de la navegación flotante (~72px) */
    bottom: calc(84px + env(safe-area-inset-bottom, 0px));
    z-index: 1001;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.22);
    padding: 11px 18px;
    border-radius: 4px;
    font-weight: 600;
    background: #b7892b;
    border-color: #b7892b;
    color: #fff;
  }

  .gs-cortes-filtros {
    position: sticky;
    top: 0;
    z-index: 3;
    background: #fff;
    padding: 8px 0 6px;
    margin-bottom: 4px;
    border-bottom: 1px solid #eef1f3;
  }
  .gs-cortes-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .gs-chip {
    border: 1px solid #d3d9de;
    background: #fff;
    border-radius: 3px;
    padding: 3px 12px;
    font-size: 0.76rem;
    font-weight: 600;
    color: #6c757d;
    cursor: pointer;
  }
  .gs-chip.activo { background: #0f2336; border-color: #0f2336; color: #fff; }
  .gs-cortes-vacio { padding: 14px 0; text-align: center; color: #9ca3af; font-size: 0.85rem; }

  /* Sin brillos ni bordes giratorios: caja con filo dorado */
  .gs-totales-glow { box-shadow: none !important; background: #0f2336 !important; animation: none !important; }
  .gs-totales-glow::before, .gs-totales-glow::after { display: none !important; }
`;




