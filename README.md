# Controles

Proyecto base para la app **Controles**, preparado como web estática servida por Express y empaquetable como APK Android con Capacitor.

## Estructura

- `index.html`, `style.css`, `script.js`: interfaz web.
- `manifest.webmanifest`, `sw.js`, iconos: base PWA.
- `server.js`: servidor Express para local/despliegue y endpoint `/api/salud`.
- `capacitor.config.json`: configuración de la app Android.
- `scripts/parchear-android.js`: parche nativo post `cap add android` para WebAuthn/assetlinks.
- `.github/workflows/build-apk.yml`: workflow para compilar APK firmada en GitHub Actions.

## Desarrollo local

```bash
npm install
npm start
```

Abrir `http://localhost:3000`.

## Android / Capacitor

La carpeta `android/` y `www/` se generan; no se versionan.

```bash
npm install
npx cap add android
node scripts/parchear-android.js
mkdir -p www
cp index.html style.css script.js sw.js manifest.webmanifest icon-192.png icon-512.png icon-512-maskable.png www/
npx cap sync android
```

## Antes de publicar

- Cambiar `capacitor.config.json` → `server.url` por la URL real.
- Cambiar `appId` si vas a publicar con otro identificador.
- Configurar secrets de firma en GitHub: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
- Si usas passkeys/assetlinks, definir `APK_SHA256` en el entorno del servidor con la huella SHA-256 del certificado de firma.
