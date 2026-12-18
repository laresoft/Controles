# MEMORY.md — Controles
Memoria entre sesiones. Máximo ~50 líneas. No guardar credenciales ni datos personales.

## Estado actual
- Web + APK: `https://controles-f1up.onrender.com`. `/api/salud` con `db: ok`. Render usa `DATABASE_URL` pooled de Neon y `APP_URL` con esa URL; plan gratuito duerme tras ~15 min.
- `sw.js` en `controles-v133`: en edición solo aparece Actualizar (sin Guardar, tampoco el antiguo “guardar como nuevo” de Pedidos); hover intenso opción B en cerrar de formularios y en Guardar/Actualizar (con contorno blanco); animación de entrada en todas las secciones al usar el pie/logo; márgenes fluidos solo en Inicio; hover opción B en iconos de acciones. Pie de todas las páginas con “Solicitud Pedidos”. Materiales de Reservas: hover rojo en eliminar y verde en agregar; al agregar se centra la fila nueva (`block: 'center'` + `scroll-margin-bottom` del alto del pie) y enfoca Cantidad (solo en el click, no en cargas internas). Pedidos: listado/PDF con “N° Solicitud” y solicitante con el mismo desplegable/modal persistente de Compras (tabla `compras_solicitantes`). Estado en el formulario es desplegable (`Enviada`, `Anulada`, `Finalizada`); al editar un registro con estado histórico se agrega solo para esa fila una opción `Anterior: <valor>` (`data-estado-anterior`) para no sobrescribirlo, y se quita al limpiar el formulario. En el listado, las solicitudes con estado que empieza por «Anulada» se marcan con `.fila-anulada` y aparecen tachadas en rojo (2 px), salvo la celda de estado, cuyo texto «Anulada» se muestra en ese mismo rojo (acciones y checkbox normales; etiquetas móviles sin tachar). Servidor sin validación estricta de estado para no rechazar esos registros. Pedidos: “Gestión de Solicitud de Pedidos” en el encabezado, “Solicitud de Pedidos” como título y “Número de Solicitud” en el formulario (campo interno `numero_pedido`). Modales: hover opción B en todos sus botones (rojo en cerrar/eliminar solicitante, azul con contorno blanco en Guardar/Ok, verde en Finalizada). En Inicio, tarjeta “Solicitud de Pedidos” con texto “Registro de las Solicitudes de Pedidos, actualizaciones y avisos.” y enlace del pie “Solicitud Pedidos” (solo en `index.html`). Inicio: tarjeta “Pedido Compras” con texto “Registro de Pedidos de Compras, seguimiento, actualizaciones y avisos.”; pie de las cinco páginas con “Pedido Compras” (texto, `title` y `aria-label`).
- Secciones: Inicio, Servicios, Reservas, Pedidos y Compras. Misma cabecera (`Control y Avisos`, logo a Inicio, ternica a la derecha) y pie fijo (Inicio, Servicios, Reservas, Solicitud Pedidos, Pedido Compras, Cerrar). Sin pestañas.
- CRUD completo por sección con formulario oculto que se abre con “Ingresar datos”; buscador, selección y PDF por fila/selección; sin botón Recargar. Fechas obligatorias con tope local y formato `DD/MM/YYYY` en tablas/API.
- Servicios: `N° SOLICITUD` antes que `N° PEDIDO`; aviso por correo texto plano (`Aviso: Renovación de Servicio`). Reservas: `Solicitante` desplegable obligatorio y `correo_liberacion` opcional precargado; correo al crear/editar solo si fecha reserva es hoy en `America/Asuncion`.
- Compras: solicitantes persistidos con modal `Otro`; aviso con Cantidad + Días y botón Finalizada; correos de compra nueva (48 h), seguimiento y cambio de estado. Sin columnas Aviso/Contador/Correos. Solicitudes: seguimiento por correo `Aviso de Seguimiento` al solicitante cada 3 días desde el guardado solo con estado `Enviada`; `pedidos.seguimiento_proximo_envio` (NULL = cancelado) se activa al entrar en Enviada, se conserva al re-guardar Enviada y se anula con `Anulada`/`Finalizada` o al eliminar. Revisión en `revisarTodo()` (arranque + 15 min); sin correo registrado se omite y se registra en logs. Solo servidor: no sube caché web.
- PDF de referencia generado: `Funcionamiento-Compras.pdf` (no versionado, no incluir en commits salvo pedido explícito).
- APK firmada apunta a la URL pública; cambios web llegan sin reinstalar (cerrar/abrir). `capacitor.config.json.server.url` debe seguir esa URL.

## Decisiones (y por qué)
- Neon + Express: los datos no se guardan en archivos; abrir HTML con doble clic no funciona.
- Lanzadores `iniciar.sh` / `INICIAR.bat`: en este WSL el `npm` es el de Windows y `npm start` desde `/home/...` cae en `C:\Windows\server.js`.
- Render gratuito + hook de deploy en `deploy-web.yml`; no subir `.env`, tokens ni credenciales.
- Correo compartido por env vars (Brevo/SMTP/Resend/SendGrid); PDF generado en servidor con `pdfkit`.
- Cache: subir `NOMBRE_CACHE` en `sw.js` en cada cambio web (HTML/CSS/JS/iconos/fotos). `sw.js` excluye `/api/*` y `/.well-known/*`.
- Animación de entrada: `sessionStorage['entrada-seccion']` se marca al hacer clic en links del pie o logo y se consume al cargar la página destino; `prefers-reduced-motion` la desactiva.
- En edición, el submit lleva un solo icono asignado por `estadoBotonSubmit`; antes tenía Guardar y Actualizar y se ocultaban por CSS. Pedidos ya no tiene botón “Guardar como nuevo” (`btn-guardar-nuevo-pedidos`): se eliminó del HTML y su lógica quedó sin uso.
- El hover opción B usa fondo/borde intensos, glow y `brightness/saturate`; rojo (`--peligro`) en cerrar de edición, azul con `outline: 2px solid #fff` en Guardar/Actualizar (`[id^="btn-submit-"]`).

## Aprendizajes y errores a evitar
- Usar `./iniciar.sh` (WSL) o `INICIAR.bat` (Windows); nunca `npm start` directo desde `/home/...`.
- Abrir siempre `http://localhost:3000/...`, nunca `file://`.
- `CREATE TABLE IF NOT EXISTS` no migra tablas existentes: cambios de esquema requieren migración manual.
- Si Render da `ENOTFOUND`, revisar `DATABASE_URL` (debe ser la cadena pooled, no la URL web).
- En bash WSL puede no haber `node` en PATH; verificar sintaxis con el checador de paréntesis de Python si hace falta.
- Tras push, verificar `/api/salud` y `sw.js` en producción; avisar `Ctrl+F5` / cerrar y abrir la APK.
