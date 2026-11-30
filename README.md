# Controles

Aplicación web para gestionar **Servicios**, **Reservas** y **Pedidos**, con persistencia en PostgreSQL (Neon, plan gratuito) y base para empaquetado Android con Capacitor.

## Categorías

### Servicios
- Número de Pedido
- Proveedor
- Tipo de Servicio
- Fecha primera hoja servicio

### Reservas
- Fecha
- Número de Reserva
- Centro de Coste
- Destino
- Descripción Material
- Código

### Pedidos
- Fecha
- Número de Pedido
- Solicitante
- Tipo de Solicitud
- Descripción
- Estado

## Requisitos

- Node.js >= 22
- Base de datos PostgreSQL (recomendado [Neon](https://neon.tech/) plan gratuito)

## Configuración

1. Copia `.env.example` a `.env`.
2. Completa `DATABASE_URL` con la cadena de conexión de Neon (Dashboard > Connect; usa la opción **pooled** si la ves).
3. Ajusta `APP_URL` a la URL pública cuando despliegues.

```bash
cp .env.example .env
npm install
npm start
```

Si desde WSL `npm start` muestra `Cannot find module C:\Windows\server.js`, estás usando el npm de Windows. En ese caso usa el lanzador:

```bash
./iniciar.sh
```

O ejecútalo desde Windows (terminal o doble clic en `INICIAR.bat`):

```bat
pushd \\wsl.localhost\Ubuntu\home\lester\Project\Controles
npm install
INICIAR.bat
```

Abrir la app desde el servidor, por ejemplo `http://localhost:3000/servicios.html`. No abrir los HTML con doble clic: los datos se guardan a través de la API.

Al iniciar, el servidor crea las tablas si no existen: `servicios`, `reservas`, `pedidos`.

## API

- `GET /api/salud`
- `GET/POST /api/servicios`
- `PUT/DELETE /api/servicios/:id`
- `GET/POST /api/reservas`
- `PUT/DELETE /api/reservas/:id`
- `GET/POST /api/pedidos`
- `PUT/DELETE /api/pedidos/:id`

## Despliegue público (Render, plan gratuito)

El repositorio incluye `render.yaml`. En Render: **New → Blueprint** y selecciona `laresoft/Controles` (rama `main`). El blueprint ya define `npm ci`, `npm start` y la comprobación `/api/salud`; durante el primer deploy Render pedirá estos valores:

- `DATABASE_URL`: la cadena **pooled** de Neon (la misma que usas en `.env`).
- `APP_URL`: la URL HTTPS que te asigne Render, por ejemplo `https://controles.onrender.com`.
- `APK_SHA256`: huella del certificado de la APK (puede dejarse vacía al principio).

También se puede crear el servicio a mano como **Web Service**: Runtime `Node`, Build `npm ci`, Start `npm start`, Health Check `/api/salud`, variables anteriores.

Verificación: abrir `https://<tu-servicio>.onrender.com/api/salud` debe devolver `"db":"ok"`. Después entra desde cualquier dispositivo a `https://<tu-servicio>.onrender.com/` y prueba los formularios. La URL de este despliegue es `https://controles-f1up.onrender.com`.

El plan gratuito duerme el servicio tras 15 minutos sin tráfico; el primer acceso siguiente tarda alrededor de un minuto.

### Deploy automático
Si Render no tiene autorizada la GitHub App (por eso no aparece el repositorio en el selector), el servicio se creó con **Public Git Repository** y no hace auto-deploy. Para automatizarlo:

1. En Render → servicio **controles** → **Settings** → **Deploy > Deploy Hook**, copia el URL del hook.
2. En GitHub → repo `laresoft/Controles` → **Settings → Secrets and variables → Actions**, crea el secret `RENDER_DEPLOY_HOOK_URL` con ese URL.
3. El workflow `.github/workflows/deploy-web.yml` llama al hook en cada push a `main` que toque archivos web. Si el secret falta, el paso se omite sin fallar.

## Android / Capacitor

`android/` y `www/` son carpetas generadas y están ignoradas.

```bash
npm install
npx cap add android
node scripts/parchear-android.js
mkdir -p www
cp index.html servicios.html reservas.html pedidos.html style.css script.js sw.js manifest.webmanifest favicon.ico favicon-32.png favicon-64.png icon-192.png icon-512.png icon-512-maskable.png www/
npx cap sync android
```

El workflow añade además la configuración de firma con `scripts/configurar-firma.js`; no hace falta editar `build.gradle` a mano.

Antes de compilar/publicar:
- Actualiza `capacitor.config.json` → `server.url` con la URL pública de Render y haz push a `main`: eso dispara `build-apk.yml`. El workflow también se dispara con cambios en HTML/CSS/JS/iconos, para que la APK no se quede desactualizada. La APK se descarga como artefacto `controles-apk`.
- Configura los secrets de firma en GitHub Actions: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Si falla la compilación, el propio workflow guarda `docs/ci-error.txt` con el diagnóstico para facilitar la corrección.
- Los cambios de contenido (HTML/CSS/JS) llegan solos a las APK ya instaladas porque la app carga la URL pública; solo hace falta reinstalar la APK cuando cambie el icono, `capacitor.config.json` o dependencias nativas.
- Obtén la huella SHA-256 del certificado (`keytool -list -v -keystore controles.p12 -storetype pkcs12` o `keytool -printcert -jarfile app-release.apk`) y defínela como `APK_SHA256` en Render; verifica `/.well-known/assetlinks.json`. Sin este valor devuelve `[]` y Android no podrá verificar los enlaces del dominio.
