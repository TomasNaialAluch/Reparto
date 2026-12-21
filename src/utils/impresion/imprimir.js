// Manda una página HTML a la impresora sin tocar la pantalla: la arma en un marco invisible y abre el cuadro de imprimir.
// La impresora térmica se elige ahí (queda recordada en Windows / Chrome). El ancho del papel se guarda en este equipo.

const CLAVE_ANCHO = 'ticketAnchoPapel';

export const anchoGuardado = () => {
  try { return Number(localStorage.getItem(CLAVE_ANCHO)) === 58 ? 58 : 80; } catch { return 80; }
};
export const guardarAncho = (ancho) => {
  try { localStorage.setItem(CLAVE_ANCHO, String(ancho)); } catch { /* sin almacenamiento: queda 80 mm */ }
};

export const imprimirHtml = (html) => new Promise((resolve) => {
  const marco = document.createElement('iframe');
  marco.setAttribute('aria-hidden', 'true');
  Object.assign(marco.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(marco);
  const doc = marco.contentDocument;
  doc.open(); doc.write(html); doc.close();
  const listo = () => {
    marco.contentWindow.focus();
    marco.contentWindow.print();
    // El cuadro de imprimir frena el código hasta cerrarse; después se saca el marco.
    setTimeout(() => { marco.remove(); resolve(); }, 500);
  };
  if (doc.readyState === 'complete') setTimeout(listo, 50); else marco.onload = listo;
});
