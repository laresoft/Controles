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

## Android / Capacitor

`android/` y `www/` son carpetas generadas y están ignoradas.

```bash
npm install
npx cap add android
node scripts/parchear-android.js
mkdir -p www
cp index.html style.css script.js sw.js manifest.webmanifest icon-192.png icon-512.png icon-512-maskable.png www/
npx cap sync android
```

Antes de compilar/publicar:
- Actualiza `capacitor.config.json` → `server.url`.
- Configura secrets de firma en GitHub Actions: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
- Si usas passkeys/assetlinks, define `APK_SHA256` en el entorno del servidor.
