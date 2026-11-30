const fs = require('fs');
const path = require('path');

const raiz = path.resolve(__dirname, '..');
const raizMain = path.join(raiz, 'android', 'app', 'src', 'main');
const archivoStrings = path.join(raizMain, 'res', 'values', 'strings.xml');
const archivoManifest = path.join(raizMain, 'AndroidManifest.xml');
const configPath = path.join(raiz, 'capacitor.config.json');

// Capacitor instala iconos genéricos; copiamos los nuestros para el launcher.
const densidades = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];
const archivosIcono = ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png'];
for (const densidad of densidades) {
  const origen = path.join(raiz, 'android-icon', `mipmap-${densidad}`);
  const destino = path.join(raizMain, 'res', `mipmap-${densidad}`);
  for (const archivo of archivosIcono) {
    const rutaOrigen = path.join(origen, archivo);
    if (!fs.existsSync(rutaOrigen)) {
      console.error(`Falta el icono de Android: ${rutaOrigen}`);
      process.exit(1);
    }
    fs.mkdirSync(destino, { recursive: true });
    fs.copyFileSync(rutaOrigen, path.join(destino, archivo));
  }
}
const archivoColor = path.join(raizMain, 'res', 'values', 'ic_launcher_background.xml');
const color = fs.readFileSync(archivoColor, 'utf8').replace(/#FFFFFF/i, '#10284F');
fs.writeFileSync(archivoColor, color, 'utf8');
console.log('Icono del launcher instalado');

const configuracion = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const origenServidor = String((configuracion.server && configuracion.server.url) || '').replace(/\/$/, '');

if (!origenServidor) {
  console.error('capacitor.config.json no define server.url; no se puede declarar asset_statements');
  process.exit(1);
}

const assetStatements = `[{"include": "${origenServidor}/.well-known/assetlinks.json"}]`;
const linea = `    <string name="asset_statements" translatable="false">${assetStatements}</string>`;

let strings = fs.readFileSync(archivoStrings, 'utf8');
if (strings.includes('name="asset_statements"')) {
  strings = strings.replace(/<string name="asset_statements"[^>]*>[\s\S]*?<\/string>/, linea);
} else {
  strings = strings.replace('</resources>', `${linea}\n</resources>`);
}
fs.writeFileSync(archivoStrings, strings, 'utf8');
console.log('strings.xml: asset_statements configurado');

let manifest = fs.readFileSync(archivoManifest, 'utf8');
const meta = `        <meta-data\n            android:name="asset_statements"\n            android:resource="@string/asset_statements" />\n`;
if (manifest.includes('android:name="asset_statements"')) {
  manifest = manifest.replace(/[ \t]*<meta-data\s+android:name="asset_statements"[\s\S]*?\/>\n/, meta);
} else {
  const inicio = manifest.indexOf('<application');
  const finEtiqueta = inicio === -1 ? -1 : manifest.indexOf('>', inicio);
  if (finEtiqueta === -1) {
    console.error('No se encontró la etiqueta <application> en AndroidManifest.xml');
    process.exit(1);
  }
  manifest = manifest.slice(0, finEtiqueta + 1) + '\n' + meta + manifest.slice(finEtiqueta + 1);
}
fs.writeFileSync(archivoManifest, manifest, 'utf8');
console.log('AndroidManifest.xml: asset_statements configurado');
