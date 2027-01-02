// Los ajustes del monitor del negocio que se cambian desde otro lado (el chat, también en el celular). Van en
// `pantalla_publicidad/ajustes`, cada uno con la hora en que se cambió: { volumen: { valor: 0.5, en: 1767… } }. El monitor aplica
// solo los que todavía no aplicó, así no pisa lo que después se cambió a mano en esa computadora.

/** Las partes de la publicidad y las diapositivas que se pueden prender o apagar. */
export const PARTES_PUBLICIDAD = ['pagina', 'cuenta', 'seguimiento', 'calidad', 'rosita', 'clima', 'dolar', 'noticias_carne', 'noticias_generales'];
export const DIAPOSITIVAS_PUBLICIDAD = ['bienvenida', 'precios', 'trabajamos', 'bot'];

const SUELTOS = ['volumen', 'vozPublicidad', 'cadaMin', 'precios'];

/** { ajustes, hasta }: los ajustes de esta compu con lo nuevo aplicado, y hasta qué hora ya se aplicó. Nada nuevo → ajustes null. */
export const aplicarRemotos = (ajustes, remotos, desde = 0) => {
  const nuevos = Object.entries(remotos || {}).filter(([, v]) => Number(v?.en) > desde).sort((a, b) => a[1].en - b[1].en);
  if (!nuevos.length) return { ajustes: null, hasta: desde };
  const r = { ...ajustes, partes: { ...ajustes.partes }, activas: [...(ajustes.activas || [])] };
  nuevos.forEach(([k, { valor }]) => {
    const parte = k.replace(/^parte_/, '');
    if (SUELTOS.includes(k)) r[k] = valor;
    else if (PARTES_PUBLICIDAD.includes(parte)) r.partes[parte] = !!valor;
    else if (DIAPOSITIVAS_PUBLICIDAD.includes(parte)) r.activas = valor ? [...new Set([...r.activas, parte])] : r.activas.filter((x) => x !== parte);
  });
  return { ajustes: r, hasta: nuevos.at(-1)[1].en };
};
