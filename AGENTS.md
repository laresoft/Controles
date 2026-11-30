# AGENTS.md - Controles
Web para registrar información sobre Servicios, Reservas y Pedidos con conexión a una base de datos en Neon. Con ella se puede llevar un control de las diferentes acciones realizadas y se pueden generar avisos en forma de notificaciones vía Email.
- Tecnología: Express 5 (`server.js`, CommonJS) sirve el HTML estático desde la raíz del repositorio junto con la API; PostgreSQL a través de `pg`. `package.json` no tiene scripts de pruebas, lint ni verificación de tipos.
- Configuración: copiar `.env.example` a `.env`, completar `DATABASE_URL` (Neon plan gratuito; usar cadena pooled desde Dashboard > Connect) y ejecutar `npm install` / `npm start`. `PORT` por defecto es 3000. Si falta la base de datos o es inválida, el arranque falla en `inicializarDb()`; `DATABASE_SSL=false` solo debe usarse con PostgreSQL local.
- En este equipo WSL, `npm` apunta al de Windows (`/mnt/c/...`): `npm start` desde `/home/lester/...` cae a `C:\Windows\server.js`. Para arrancar, usar `./iniciar.sh` desde WSL o `INICIAR.bat` desde Windows; ambos hacen `pushd` a la ruta UNC antes de ejecutar `node server.js`.
- No hay carpeta de migraciones: `inicializarDb()` en `server.js` ejecuta `CREATE TABLE IF NOT EXISTS` al iniciar para `servicios`, `reservas` y `pedidos`. Modificar esas sentencias no cambia una base de datos ya existente.
- API: `GET/POST /api/{servicios,reservas,pedidos}` y `PUT/DELETE /api/{servicios,reservas,pedidos}/:id`; `GET /api/salud` también comprueba la base de datos. Las fechas usan `YYYY-MM-DD`; el servidor recorta los textos, rechaza fechas inválidas y exige los campos obligatorios de cada categoría.
- La interfaz es multipágina: `index.html` es el inicio y `servicios.html`, `reservas.html`, `pedidos.html` contienen el CRUD. El encabezado debe decir `Control y Avisos`; `Avisos` es solo texto, no un bloque ni un panel.
- `script.js` elige la lógica según `document.body.dataset.page`; las claves deben coincidir con `CATEGORIAS` y las páginas necesitan `form-<cat>`, `tbody-<cat>`, `btn-submit-<cat>` y `btn-cancel-<cat>`. Agregar una categoría requiere una página HTML con su `data-page`, una entrada en `CATEGORIAS`, tabla y rutas en el servidor, y actualizar la lista de caché de `sw.js` y la copia de archivos del flujo de trabajo de APK.
- `sw.js` guarda la interfaz en caché; aumentar `NOMBRE_CACHE` cuando cambien HTML/CSS/JS o los iconos (`favicon*.png`, `favicon.ico`, `icon-*.png`). Las rutas `/api/*` y `/.well-known/*` omiten la caché.
- Despliegue público: `render.yaml` define un Web Service gratuito con `npm ci` / `npm start` y health check `/api/salud`. En Render se rellenan `DATABASE_URL` (Neon pooled), `APP_URL` (URL HTTPS final) y `APK_SHA256`. `server.js` escucha en `0.0.0.0` (obligatorio en Render) y usa `RENDER_EXTERNAL_URL` para mostrar la URL pública en los logs. El plan gratuito se duerme tras 15 min inactivo; no subir `.env` ni credenciales al repositorio. Como Render usa Public Git Repository, `deploy-web.yml` dispara el hook de Render en cada push web mediante el secret `RENDER_DEPLOY_HOOK_URL`.
- `android/` y `www/` se generan y están ignoradas. `build-apk.yml` regenera Android, declara los asset links e instala los iconos del launcher desde `android-icon/` con `scripts/parchear-android.js`, copia los archivos web a `www/`, sincroniza, configura la firma con `scripts/configurar-firma.js` y compila; publica el artefacto `controles-apk` y, si falla, guarda `docs/ci-error.txt` con el diagnóstico. Si cambia el icono, regenerar también `android-icon/` (Capacitor no lo genera desde los PNG de la raíz). Mantener `package-lock.json` en el repositorio (`npm ci`). El flujo se activa con cambios en el propio flujo, scripts, Capacitor, `package.json`, `package-lock.json` o cualquiera de los archivos web copiados a `www/`.
- `capacitor.config.json.server.url` apunta a la URL pública de Render (`https://controles-f1up.onrender.com`); si Render cambia la URL, actualizarla aquí y hacer push para regenerar la APK. `APK_SHA256` debe configurarse en Render para assetlinks/passkeys; sin él, `/.well-known/assetlinks.json` devuelve `[]`. Los secrets de firma (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) deben existir en GitHub Actions o el workflow falla al firmar.
- Verificación puntual: `node --check server.js && node --check script.js && node --check scripts/parchear-android.js`; luego `npm start` con un `DATABASE_URL` real y probar el CRUD de cada página. En bash dentro de este entorno WSL puede no haber `node` en el PATH.
## Convenciones
- Textos de la interfaz en español.
- Código simple, nombres descriptivos y comentarios solo donde aporten.
- Diseño limpio y responsive; cualquier pantalla nueva debe verse bien en el móvil. 
## Forma de trabajar
- Haz solo lo que se pide: no añadas funcionalidades por tu cuenta.
- Cambios pequeños y enfocados; no reescribas lo que ya funciona.
- Al terminar, resume qué has cambiado y cualquier decisión que deba revisar. 
## Memoria
- Al empezar, lee `MEMORY.md` para conocer el estado del proyecto y las decisiones tomadas.
- Al terminar una tarea, actualízalo: estado actual, decisiones importantes (con su porqué) y errores a evitar.
- Mantenlo breve (máximo ~50 líneas): resume o elimina lo que ya no aporte.
- Si algo se convierte en una regla permanente, propón moverlo a `AGENTS.md` en lugar de dejarlo en la memoria.
- No guardes nunca datos sensibles (claves, tokens, datos personales).
