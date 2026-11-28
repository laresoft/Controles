const express = require('express');
const path = require('path');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;
const APP_URL = process.env.APP_URL || 'https://controles.example.com';
const PAQUETE_ANDROID = 'com.controles.app';
const HUELLA_APK = process.env.APK_SHA256 || '';

app.use(express.json());

app.use((req, res, next) => {
  const ruta = req.path.toLowerCase();
  const sensible =
    ruta.startsWith('/.env') ||
    ruta.startsWith('/.git') ||
    ruta.startsWith('/android/') ||
    ruta.endsWith('.apk') ||
    ['/server.js', '/package.json', '/package-lock.json', '/readme.md'].includes(ruta);
  if (sensible) return res.status(404).end();
  next();
});

function bytesHuellaAPK(valor) {
  const texto = String(valor || '').trim();
  if (!texto) return null;
  if (/^[0-9a-f:]+$/i.test(texto)) {
    const hex = texto.replace(/:/g, '');
    return /^[0-9a-f]{64}$/i.test(hex) ? Buffer.from(hex, 'hex') : null;
  }
  if (/^[A-Za-z0-9_-]{43}$/.test(texto)) return Buffer.from(texto, 'base64url');
  return null;
}

const huella = bytesHuellaAPK(HUELLA_APK);
app.get('/.well-known/assetlinks.json', (req, res) => {
  if (!huella) return res.json([]);
  res.json([{
    relation: [
      'delegate_permission/common.handle_all_urls',
      'delegate_permission/common.get_login_creds'
    ],
    target: {
      namespace: 'android_app',
      package_name: PAQUETE_ANDROID,
      sha256_cert_fingerprints: [huella.toString('hex').toUpperCase().match(/.{2}/g).join(':')]
    }
  }]);
});

app.use(express.static(__dirname));

app.get('/api/salud', (_req, res) => {
  res.json({ ok: true, app: 'Controles', url: APP_URL });
});

app.listen(port, () => {
  console.log(`Controles escuchando en http://localhost:${port}`);
});
