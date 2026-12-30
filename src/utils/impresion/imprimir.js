// Manda una página HTML a la impresora sin tocar la pantalla: la arma en un marco invisible y abre el cuadro de imprimir.
// La impresora térmica se elige ahí (queda recordada en Windows / Chrome). El ancho del papel se guarda en este equipo.

const CLAVE_ANCHO = 'ticketAnchoPapel';

export const anchoGuardado = () => {
  try { return Number(localStorage.getItem(CLAVE_ANCHO)) === 80 ? 80 : 58; } catch { return 58; }
};
export const guardarAncho = (ancho) => {
  try { localStorage.setItem(CLAVE_ANCHO, String(ancho)); } catch { /* sin almacenamiento: queda 58 mm */ }
};

export const imprimirHtml = (html) => new Promise((resolve) => {
  const marco = document.createElement('iframe');
  marco.setAttribute('aria-hidden', 'true');
  Object.assign(marco.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(marco);
  const doc = marco.contentDocument;
  doc.open(); doc.write(html); doc.close();
  const listo = async () => {
    // Espera a que carguen las fuentes y las imágenes de la página: si no, se imprime con letra de reemplazo.
    try { await marco.contentDocument.fonts?.ready; } catch { /* sin fuentes que esperar */ }
    await Promise.all([...marco.contentDocument.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; }))));
    marco.contentWindow.focus();
    marco.contentWindow.print();
    // En la compu el cuadro de imprimir frena el código hasta cerrarse; después se saca el marco.
    // En el celular no frena: si se saca enseguida, puede salir una hoja en blanco. Ahí se deja un rato (es invisible).
    const celular = window.matchMedia?.('(pointer: coarse)').matches;
    setTimeout(resolve, 500);
    setTimeout(() => marco.remove(), celular ? 120000 : 500);
  };
  if (doc.readyState === 'complete') setTimeout(listo, 50); else marco.onload = listo;
});
