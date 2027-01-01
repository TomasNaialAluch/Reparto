// Las fuentes del comprobante (Playfair Display, Oswald, Inter y Montserrat para el total), con la dirección que les da Vite, para que la página que se
// manda a imprimir las cargue aunque sea un marco aparte.
import playfair400 from '@fontsource/playfair-display/files/playfair-display-latin-400-normal.woff2?url';
import playfair700 from '@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff2?url';
import montserrat700 from '@fontsource/montserrat/files/montserrat-latin-700-normal.woff2?url';
import inter400 from '@fontsource/inter/files/inter-latin-400-normal.woff2?url';
import inter500 from '@fontsource/inter/files/inter-latin-500-normal.woff2?url';
import inter600 from '@fontsource/inter/files/inter-latin-600-normal.woff2?url';
import inter700 from '@fontsource/inter/files/inter-latin-700-normal.woff2?url';
import oswald500 from '@fontsource/oswald/files/oswald-latin-500-normal.woff2?url';
import oswald600 from '@fontsource/oswald/files/oswald-latin-600-normal.woff2?url';

const abs = (url) => new URL(url, window.location.href).href;
const cara = (familia, peso, url) => `@font-face { font-family: '${familia}'; font-weight: ${peso}; font-style: normal; font-display: block; src: url(${abs(url)}) format('woff2'); }`;

export const fuentesComprobanteCss = () => [
  cara('Playfair Display', 400, playfair400), cara('Playfair Display', 700, playfair700), cara('Montserrat', 700, montserrat700),
  cara('Oswald', 500, oswald500), cara('Oswald', 600, oswald600),
  cara('Inter', 400, inter400), cara('Inter', 500, inter500), cara('Inter', 600, inter600), cara('Inter', 700, inter700),
].join('\n');
