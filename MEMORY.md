# MEMORY.md — Controles
Memoria del proyecto entre sesiones. Máximo ~50 líneas: resume o elimina lo que ya no aporte.

## Estado actual
- Web pública desplegada en Render: `https://controles-f1up.onrender.com`; `/api/salud` devuelve `db: ok`. Render usa `DATABASE_URL` pooled de Neon y `APP_URL` con esa URL.
- APK firmada compilada localmente con JDK/SDK portátiles: `C:\Users\Lester\Desktop\controles-release.apk` (3,3 MB), huella `FA:94:...:B6:50`, apunta a la URL pública y `/.well-known/assetlinks.json` coincide. Incluye el icono de inicial **C** azul con campana en los recursos `mipmap` del launcher (verificado en la APK).
- Icono web: `favicon.ico`, `favicon-32.png`, `favicon-64.png` e `icon-*.png` con inicial **C** y campana en monocromo azul; `sw.js` usa caché `controles-v35` (icono `ternica.svg` a la derecha del encabezado con campana ampliada y banda diagonal "La" sobre "Ternica"; el modal se abre al pasar el ratón y se cierra al salir, pero queda fijo si se hace click; no tiene botón `Ok`, se cierra con la cruz, Escape o tocando fuera; el icono va a la izquierda del título "La Ternica" en la cabecera (sin texto duplicado); el cuerpo muestra una lista vertical con imagen a la izquierda y nombre a la derecha: Diego Lutzen, Luis Conde, Fernando Saracho y Lester Regalado, con las fotos reales `persona-*-rostro.jpg` recortados al rostro a 768 px y 80×80 en pantalla (fuente: PNG de `C:\Users\Lester\Desktop\La ternica`); al pasar el mouse sobre cada foto aparece una lupa circular `.lupa-lente` de 320 px que amplía 4× y sigue al cursor (se oculta al salir o al cerrar el modal); el botón de cerrar se agranda al pasar el mouse; sin pestañas en ninguna página; pie fijo con cuatro accesos y botón Cerrar que abre un modal de confirmación con los estilos del de Avisos: cruz secundaria arriba a la derecha, sin Cancelar inferior y botón "Ok"; al confirmar sale de la APK vía `Capacitor.Plugins.App.exitApp()`, con fallback a `window.close()`/inicio en navegador; inicio con frase única y tarjetas con icono/texto corto/flecha; logo del encabezado casi a lo alto y enlazado a Inicio, fecha obligatoria, tope del equipo, sin botón Recargar, buscador en las tres secciones, botón Avisos verde, modal con entrada suave estilo macOS, sin teclado automático y texto "Ingrese el plazo para el aviso", cruz secundaria arriba a la derecha, sin Cancelar inferior y confirmación "Guardar aviso" con icono; botones con iconos SVG). Iconos del launcher de Android en `android-icon/`: Capacitor no los genera desde la raíz, por eso `scripts/parchear-android.js` los copia al regenerar `android/`.
- `build-apk.yml` ya compila y publica el artefacto `controles-apk` (run #10 exitoso). La causa del fallo anterior era un password de keystore con caracteres no ASCII en GitHub; se normaliza antes de firmar.
- Web con Express + PostgreSQL/Neon en funcionamiento local.
- Categorías Servicios, Reservas y Pedidos con formulario, listado, edición y eliminación. Fechas con tope local del equipo; sin botón Recargar. Servicios tiene botón Avisos: modal guarda `aviso_fecha`/`aviso_cantidad`/`aviso_unidad`, muestra `fecha · plazo` y se recalcula al editar `fecha_primera_hoja`.
- Conexión a Neon configurada en `.env` local (no versionado). Verificado `GET /api/salud` con `db: ok`.
- Verificado ciclo `POST` → `GET` → `DELETE` en las tres categorías (Servicios, Reservas y Pedidos) contra Neon; los registros de prueba se eliminaron.

## Decisiones (y por qué)
- Los datos se guardan en Neon, no en archivos locales: se requiere backend y `.env`; abrir los HTML con doble clic no guarda datos.
- Se usan lanzadores `iniciar.sh` / `INICIAR.bat`: en este equipo WSL el `npm` es el de Windows y `npm start` desde `/home/...` cae a `C:\Windows\server.js`.
- Publicación elegida: Render Web Service gratuito (`render.yaml`) + Neon; se acepta el arranque en frío de ~1 min para no pagar. La APK debe apuntar a la URL pública y se reconstruye desde GitHub Actions.
- `build-apk.yml` ahora también se dispara con cambios en los archivos web para que la APK no quede desincronizada; requiere los secrets de firma configurados.
- La APK carga la misma URL web, por eso los cambios visuales de Ternica se han separado en el cliente: si `Capacitor.getPlatform() === 'android'`, `script.js` aplica `apk-legado` y muestra el modal v27 (icono a la izquierda del título, sin texto extra, fotos `persona-*.jpg` a 40 px, 420 px y sin lupa); el navegador conserva el modal ampliado y la lupa. Las fotos antiguas `persona-*.jpg` se restauraron desde `bec13f6` y deben seguir en `sw.js` y en los workflows. No hace falta reinstalar la APK.
- `script.js` elige la categoría por `document.body.dataset.page`; cada página tiene su formulario y tabla.

## Aprendizajes y errores a evitar
- No mezclar bash de WSL con el npm de Windows (`/mnt/c/...`). Usar los lanzadores o Windows con `pushd \\wsl.localhost\Ubuntu\home\lester\Project\Controles`.
- Abrir siempre `http://localhost:3000/...`, nunca `file://`, para que `fetch` llegue a la API.
- No guardar en este archivo `DATABASE_URL`, tokens ni datos personales.
- Si Render falla con `getaddrinfo ENOTFOUND controles.example.com`, la variable `DATABASE_URL` de Render está mal copiada (debe ser la cadena pooled de Neon, no la URL web ni `.env.example`). `server.js` ahora lo detecta al arrancar.
- Modificar `CREATE TABLE IF NOT EXISTS` no actualiza tablas ya creadas en Neon; los cambios de esquema requieren migración/manual.

## Próximos pasos
- URL definitiva y verificada: `https://controles-f1up.onrender.com` (la que usa la APK). `RENDER_DEPLOY_HOOK_URL` apunta a ese servicio; el deploy automático ya publica ahí. El servicio `controles-p6t1` se creó por error y puede eliminarse.
- Deploy automático verificado: `deploy-web.yml` llama al hook con GET; Render desplegó `b178ac6` y ya sirve `/favicon.ico` e `/icon-512.png` idénticos al repo. `/api/salud` devuelve `db: ok` tras corregir `DATABASE_URL` en Render.
- Descargar la APK del artefacto `controles-apk` cuando se requiera una instalación con cambios nativos; los cambios web llegan solos a las APK instaladas.
- Verificar desde móvil y desde otra red que los formularios guardan y listan registros.
- Si se quiere limitar fechas futuras en el formulario, añadir `max` al input y validación en servidor; hoy no está implementado.
