// Arma firestore.rules y storage.rules a partir de acceso-correos.json (la única lista de mails).
// Uso: npm run reglas
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
// Los mails NO se guardan en GitHub (el repo es público). Salen de la variable GERENTES_CORREOS (separados por coma)
// o del archivo acceso-correos.json, que está en .gitignore. Hay un ejemplo en acceso-correos.ejemplo.json.
const archivo = join(raiz, 'acceso-correos.json');
const correos = process.env.GERENTES_CORREOS
  ? process.env.GERENTES_CORREOS.split(',')
  : existsSync(archivo) ? JSON.parse(readFileSync(archivo, 'utf8')).correos : [];

const lista = [...new Set((correos || []).map((c) => String(c).trim().toLowerCase()).filter(Boolean))];
const malos = lista.filter((c) => !/^[^\s@'"]+@[^\s@'"]+\.[^\s@'"]+$/.test(c));
if (malos.length) {
  console.error(`Mail con formato raro: ${malos.join(', ')}`);
  process.exit(1);
}
if (!lista.length) {
  console.error('❌ No hay mails de gerentes (ni GERENTES_CORREOS ni acceso-correos.json). No se generan reglas: quedarían todos afuera.');
  process.exit(1);
}
const texto = lista.map((c) => `'${c}'`).join(', ');
for (const [plantilla, salida] of [['firestore.plantilla', 'firestore.rules'], ['storage.plantilla', 'storage.rules']]) {
  writeFileSync(join(raiz, salida), readFileSync(join(raiz, 'reglas', plantilla), 'utf8').replace('__CORREOS__', texto));
}
// Las funciones del servidor usan la misma lista (para saber quién es gerente) y solo se despliega la carpeta functions.
writeFileSync(join(raiz, 'functions', 'src', 'gerentes.json'), JSON.stringify({ correos: lista }, null, 2) + '\n');
console.log(`Listo: firestore.rules, storage.rules y functions/src/gerentes.json con ${lista.length} mail(s).`);
