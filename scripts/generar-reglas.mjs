// Arma firestore.rules y storage.rules a partir de acceso-correos.json (la única lista de mails).
// Uso: npm run reglas
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const { correos } = JSON.parse(readFileSync(join(raiz, 'acceso-correos.json'), 'utf8'));

const lista = [...new Set((correos || []).map((c) => String(c).trim().toLowerCase()).filter(Boolean))];
const malos = lista.filter((c) => !/^[^\s@'"]+@[^\s@'"]+\.[^\s@'"]+$/.test(c));
if (malos.length) {
  console.error(`Mail con formato raro: ${malos.join(', ')}`);
  process.exit(1);
}
if (!lista.length) {
  console.warn('⚠️  acceso-correos.json está vacío: las reglas generadas NO dejan entrar a nadie. No las publiques así.');
}
const texto = lista.map((c) => `'${c}'`).join(', ');
for (const [plantilla, salida] of [['firestore.plantilla', 'firestore.rules'], ['storage.plantilla', 'storage.rules']]) {
  writeFileSync(join(raiz, salida), readFileSync(join(raiz, 'reglas', plantilla), 'utf8').replace('__CORREOS__', texto));
}
// Las funciones del servidor usan la misma lista (para saber quién es gerente) y solo se despliega la carpeta functions.
writeFileSync(join(raiz, 'functions', 'src', 'gerentes.json'), JSON.stringify({ correos: lista }, null, 2) + '\n');
console.log(`Listo: firestore.rules, storage.rules y functions/src/gerentes.json con ${lista.length} mail(s).`);
