const API_BASE = (window.location.protocol === 'http:' || window.location.protocol === 'https:')
  ? ''
  : 'http://localhost:3000';

function fechaLocalHoy() {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
}

function limitarFechas(form) {
  const max = fechaLocalHoy();
  form.querySelectorAll('input[type="date"]').forEach((input) => { input.max = max; });
}

// Validar que un input acepte solo letras y números (sin espacios)
function soloLetrasNumeros(valor) {
  return /^[a-zA-Z0-9]+$/.test(String(valor).trim());
}

// Validar que un input acepte solo letras en mayúsculas (sin espacios)
function soloLetrasMayusculas(valor) {
  return /^[A-ZÁÉÍÓÚÜÑ]+$/.test(String(valor).trim());
}

// Validar que un input acepte letras, números y espacios
function letrasNumerosYEspacios(valor) {
  return /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9\s]+$/.test(String(valor));
}

function textoPlazo(cantidad, unidad, esContador = false) {
  const n = Number(cantidad) || 0;
  if (esContador) {
    // Mostrar como contador decreciente: "X días restantes" tipo formato
    // La cantidad representa los días/meses/años que se suman a la fecha
    // Para mostrar cuántos quedan, calculamos la diferencia con la fecha actual
    const nombres = { dias: ['día', 'días'], meses: ['mes', 'meses'],anos: ['año', 'años'] };
    const opciones = nombres[unidad] || nombres.anos;
    return `${n} ${opciones[n === 1 ? 0 : 1]} ${esContador ? 'restantes' : ''}`.trim();
  }
  const nombres = { dias: ['día', 'días'], meses: ['mes', 'meses'], anos: ['año', 'años'] };
  const opciones = nombres[unidad] || nombres.anos;
  return `${n} ${opciones[n === 1 ? 0 : 1]}`;
}

const ICONOS = {
  guardar: `<svg class="icono-guardar" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M5 3h11l3 3v15H5z" /><path d="M8 3v6h8" /><path d="M8 21v-7h8v7" />
  </svg>`,
  actualizar: `<svg class="icono-actualizar" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" />
  </svg>`,
  cancelar: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" /></svg>`,
  editar: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 20h4L18 10l-4-4L4 16z" /><path d="M14 6l4 4" /></svg>`,
  eliminar: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 14h10l1-14" /><path d="M10 11v6M14 11v6" /></svg>`,
  aviso: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></svg>`,
  buscar: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></svg>`,
  ingresar: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14" /><path d="M5 12h14" /></svg>`,
  ocultarFormulario: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 14l6-6 6 6" /></svg>`,
  inicio: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v10h13V10" /><path d="M10 20v-6h4v6" /></svg>`,
  servicios: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14.5 6.5a4 4 0 0 0-5.2 5.2L4 17l3 3 5.3-5.3a4 4 0 0 0 5.2-5.2L14 13l-3-3z" /></svg>`,
  reservas: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></svg>`,
  pedidos: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V2h6v2" /><path d="M9 10h6M9 14h6M9 18h4" /></svg>`,
  compras: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 7V6a4 4 0 1 1 8 0v1" /><path d="M4 7h12l-1 13H5L4 7Z" /><path d="M9 11a3 3 0 0 0 6 0" /></svg>`,
  cerrar: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5" /><path d="M14 8l4 4-4 4" /><path d="M3 12h15" /></svg>`
};

function botonIcono(boton, icono, etiqueta) {
  if (!boton) return;
  boton.innerHTML = icono;
  boton.title = etiqueta;
  boton.setAttribute('aria-label', etiqueta);
  boton.classList.add('btn-icono');
}

function estadoBotonSubmit(cat, editando) {
  const boton = document.getElementById(`btn-submit-${cat}`);
  if (!boton) return;
  const etiqueta = editando ? 'Actualizar' : 'Guardar';
  boton.classList.toggle('actualizando', editando);
  botonIcono(boton, editando ? ICONOS.actualizar : ICONOS.guardar, etiqueta);
}

function actualizarBotonFormulario(cat, abierto) {
  const boton = document.getElementById(`btn-formulario-${cat}`);
  if (!boton) return;
  const etiqueta = abierto ? 'Ocultar formulario' : 'Ingresar datos';
  const icono = boton.querySelector('.icono-boton');
  const texto = boton.querySelector('.texto-boton');
  if (icono) icono.innerHTML = abierto ? ICONOS.ocultarFormulario : ICONOS.ingresar;
  if (texto) texto.textContent = etiqueta;
  boton.classList.toggle('btn-primario', !abierto);
  boton.classList.toggle('btn-secundario', abierto);
  boton.title = etiqueta;
  boton.setAttribute('aria-label', etiqueta);
  boton.setAttribute('aria-expanded', String(abierto));
}

function establecerFormulario(cat, abierto) {
  const cfg = CATEGORIAS[cat];
  const form = document.getElementById(cfg.form);
  if (form) form.classList.toggle('oculto', !abierto);
  actualizarBotonFormulario(cat, abierto);
}

function abrirFormularioNuevo(cat) {
  limpiarForm(cat);
  establecerFormulario(cat, true);
  const form = document.getElementById(CATEGORIAS[cat].form);
  const primerCampo = form?.querySelector('input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)');
  form?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  primerCampo?.focus({ preventScroll: true });
}

function cerrarFormulario(cat) {
  limpiarForm(cat);
  establecerFormulario(cat, false);
}

function iconizarBotonesEstaticos() {
  for (const cat of Object.keys(CATEGORIAS)) {
    const submit = document.getElementById(`btn-submit-${cat}`);
    if (submit) botonIcono(submit, ICONOS.guardar, 'Guardar');
    botonIcono(document.getElementById(`btn-cancelar-${cat}`), ICONOS.cancelar, 'Cancelar');
    botonIcono(document.getElementById(`btn-buscar-${cat}`), ICONOS.buscar, 'Buscar');
  }
  botonIcono(document.getElementById('btn-cerrar-aviso'), ICONOS.cancelar, 'Cerrar');
  botonIcono(document.querySelector('#form-aviso button[type="submit"]'), ICONOS.guardar, 'Guardar aviso');
  botonIcono(document.getElementById('btn-cerrar-modal-compra-generada'), ICONOS.cancelar, 'Cerrar');
  botonIcono(document.getElementById('btn-cerrar-modal-cerrar'), ICONOS.cancelar, 'Cerrar');
  botonIcono(document.getElementById('btn-cerrar-modal-ternica'), ICONOS.cancelar, 'Cerrar');
  botonIcono(document.getElementById('btn-cerrar-solicitante-compra'), ICONOS.cancelar, 'Cerrar');
  for (const cat of Object.keys(CATEGORIAS)) {
    estadoBotonSubmit(cat, false);
    actualizarBotonFormulario(cat, false);
  }
}

function iconizarPie() {
  document.querySelectorAll('.icono-pie[data-icono]').forEach((icono) => {
    icono.innerHTML = ICONOS[icono.dataset.icono] || '';
  });
}

const CATEGORIAS = {
  servicios: {
    endpoint: '/api/servicios',
    tbody: 'tbody-servicios',
    form: 'form-servicios',
    campos: ['fecha_referencia', 'numero_solicitud', 'numero_pedido', 'proveedor', 'tipo_servicio', 'correos'],
    columnas: ['fecha_referencia', 'numero_solicitud', 'numero_pedido', 'proveedor', 'tipo_servicio', 'aviso', 'contador_dias', 'correos']
  },
  reservas: {
    endpoint: '/api/reservas',
    tbody: 'tbody-reservas',
    form: 'form-reservas',
    campos: ['fecha', 'solicitante', 'numero_reserva', 'centro_coste', 'destino', 'correo_liberacion'],
    columnas: ['fecha', 'solicitante', 'numero_reserva', 'centro_coste', 'destino', 'materiales']
  },
  pedidos: {
    endpoint: '/api/pedidos',
    tbody: 'tbody-pedidos',
    form: 'form-pedidos',
    campos: ['fecha', 'numero_pedido', 'solicitante', 'tipo_solicitud', 'descripcion', 'estado'],
    columnas: ['fecha', 'numero_pedido', 'solicitante', 'tipo_solicitud', 'descripcion', 'estado']
  },
  compras: {
    endpoint: '/api/compras',
    tbody: 'tbody-compras',
    form: 'form-compras',
    campos: ['fecha', 'numero_pedido', 'tipo', 'solicitante', 'datos_compra', 'proveedor', 'estado'],
    columnas: ['fecha', 'numero_pedido', 'tipo', 'solicitante', 'datos_compra', 'proveedor', 'estado']
  }
};

const ESTADOS_PEDIDO = ['Enviada', 'Anulada', 'Finalizada'];

function esEstadoFinalizadaPedido(estado) {
  return /^finalizada\b/i.test(String(estado ?? '').trim());
}

function esValorPendiente(valor) {
  return /^pendiente$/i.test(String(valor ?? '').trim());
}

function actualizarMarcaPendiente(campo) {
  if (!campo) return;
  campo.classList.toggle('valor-pendiente', esValorPendiente(campo.value));
}

function actualizarMarcasPendientesCompras(form) {
  if (!form) return;
  form.querySelectorAll('input:not([type="hidden"]), select, textarea').forEach(actualizarMarcaPendiente);
}

function quitarEstadoAnteriorPedido(form) {
  const select = form?.querySelector('select[name="estado"]');
  if (!select) return;
  select.querySelectorAll('option[data-estado-anterior]').forEach((opcion) => opcion.remove());
}

function asegurarEstadoAnteriorPedido(form, valor) {
  const select = form?.querySelector('select[name="estado"]');
  const estado = String(valor ?? '').trim();
  if (!select || !estado || ESTADOS_PEDIDO.includes(estado)) return;
  if (Array.from(select.options).some((opcion) => opcion.value === estado)) return;
  const opcion = document.createElement('option');
  opcion.value = estado;
  opcion.textContent = `Anterior: ${estado}`;
  opcion.dataset.estadoAnterior = 'true';
  select.appendChild(opcion);
}

function ocultarCarga() {
  const cargando = document.getElementById('cargando');
  if (!cargando || cargando.classList.contains('oculto')) return;
  cargando.classList.add('oculto');
  setTimeout(() => cargando.remove(), 250);
}

function mostrarMensaje(texto, tipo = 'info') {
  const el = document.getElementById('mensaje-global');
  if (!el) return;
  el.textContent = texto || '';
  el.className = `mensaje-global ${tipo}`.trim();
  if (texto) setTimeout(() => { if (el.textContent === texto) el.textContent = ''; }, 3500);
}

function escapar(texto) {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizarBusqueda(texto) {
  return String(texto ?? '').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

async function api(ruta, opciones = {}) {
  const headers = { ...(opciones.headers || {}) };
  if (opciones.body !== undefined) headers['Content-Type'] = 'application/json';
  let resp;
  try {
    resp = await fetch(`${API_BASE}${ruta}`, { ...opciones, headers });
  } catch {
    throw new Error('No se pudo conectar con el servidor. Verifica que esté iniciado.');
  }
  if (resp.status === 204) return null;
  let datos = null;
  try { datos = await resp.json(); } catch {}
  if (!resp.ok) throw new Error((datos && datos.error) || 'Error en la solicitud');
  return datos;
}

function etiquetaColumna(col, cat) {
  if (cat === 'pedidos' && col === 'numero_pedido') return 'N° SOLICITUD';
  const etiquetas = {
    numero_solicitud: 'N° SOLICITUD',
    numero_pedido: 'N° PEDIDO',
    proveedor: 'PROVEEDOR',
    tipo: 'TIPO',
    tipo_servicio: 'TIPO SERVICIO',
    fecha_referencia: 'FECHA REFERENCIA',
    fecha_primera_hoja: 'FECHA REFERENCIA',
    aviso: 'AVISO',
    contador_dias: 'CONTADOR',
    correos: 'CORREOS',
    fecha: 'FECHA',
    datos_compra: 'DATOS DE LA COMPRA',
    solicitante: 'SOLICITANTE',
    numero_reserva: 'N° RESERVA',
    centro_coste: 'CENTRO COSTE',
    destino: 'DESTINO',
    materiales: 'MATERIALES'
  };
  return etiquetas[col] || col;
}

function formatearCantidad(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return String(valor ?? '');
  return n.toLocaleString('es-ES', { maximumFractionDigits: 3 });
}

function textoBusqueda(item) {
  return Object.values(item || {}).map((valor) => {
    if (Array.isArray(valor)) {
      return valor.map((x) => (x && typeof x === 'object' ? Object.values(x).join(' ') : String(x ?? ''))).join(' ');
    }
    if (valor && typeof valor === 'object') return Object.values(valor).join(' ');
    return String(valor ?? '');
  }).join(' ');
}

function valorColumna(cat, item, col) {
  if (cat === 'servicios' && col === 'aviso') {
    return item.aviso_fecha || '—';
  }
  return item[col] ?? '';
}

function celdaHTML(cat, item, col) {
  const valor = valorColumna(cat, item, col);
  const atributoPendiente = cat === 'compras' && esValorPendiente(valor)
    ? ' class="valor-pendiente"' : '';
  if (cat === 'reservas' && col === 'materiales') {
    const lista = Array.isArray(item.materiales) ? item.materiales : [];
    const html = lista.length
      ? lista.map((m) =>
          `<div class="material-item">` +
            `<div class="material-item-desc">${escapar(m.descripcion)}</div>` +
            `<div class="material-item-detalle">` +
              `<span><span class="material-etiqueta">Cantidad:</span> ${escapar(formatearCantidad(m.cantidad))} ${escapar(m.unidad)}</span>` +
              `<span class="material-separador">·</span>` +
              `<span><span class="material-etiqueta">Código:</span> ${escapar(m.codigo)}</span>` +
            `</div>` +
          `</div>`
        ).join('')
      : '—';
    return `<td data-label="${escapar(etiquetaColumna(col, cat))}"><div class="materiales-lista">${html}</div></td>`;
  }
  if (cat === 'servicios' && col === 'contador_dias') {
    const n = Number(valor);
    const clase = Number.isFinite(n) ? (n <= 0 ? 'contador-alerta' : n < 10 ? 'contador-aviso' : '') : '';
    return `<td data-label="${escapar(etiquetaColumna(col, cat))}"><span class="contador-badge ${clase}">${escapar(valor)}</span></td>`;
  }
  if (cat === 'compras' && col === 'estado') {
    const texto = String(valor ?? '').trim();
    const finalizada = /^finalizada/i.test(texto);
    const clase = finalizada ? ' estado-finalizada' : '';
    return `<td${atributoPendiente} data-label="${escapar(etiquetaColumna(col, cat))}"><span class="estado-compra${clase}">${escapar(valor)}</span></td>`;
  }
  return `<td${atributoPendiente} data-label="${escapar(etiquetaColumna(col, cat))}">${escapar(valor)}</td>`;
}

function filaHTML(cat, item) {
  const checked = seleccion[cat].has(String(item.id)) ? ' checked' : '';
  const celdas = CATEGORIAS[cat].columnas
    .map((col) => celdaHTML(cat, item, col))
    .join('');
  const botonAviso = (cat === 'servicios' || cat === 'compras')
    ? `<button type="button" class="btn-accion btn-icono btn-aviso" data-cat="${cat}" data-id="${item.id}" title="Aviso" aria-label="Aviso">${ICONOS.aviso}</button>`
    : '';
  const anulada = cat === 'pedidos' && /^anulada\b/i.test(String(item.estado || '').trim());
  const claseFila = anulada ? ' class="fila-anulada"' : '';
  return `<tr${claseFila}>
    <td class="col-seleccion" data-label="Seleccionar"><input type="checkbox" class="sel-fila" data-cat="${cat}" data-id="${item.id}" aria-label="Seleccionar registro"${checked}></td>
    ${celdas}
    <td class="acciones-tabla" data-label="Acciones">
      <button type="button" class="btn-accion btn-icono btn-editar" data-cat="${cat}" data-id="${item.id}" title="Editar" aria-label="Editar">${ICONOS.editar}</button>
      <button type="button" class="btn-accion btn-icono btn-eliminar" data-cat="${cat}" data-id="${item.id}" title="Eliminar" aria-label="Eliminar">${ICONOS.eliminar}</button>
      ${botonAviso}
    </td>
  </tr>`;
}

const cache = { servicios: [], reservas: [], pedidos: [], compras: [] };
const seleccion = { servicios: new Set(), reservas: new Set(), pedidos: new Set(), compras: new Set() };

function filasVisibles(cat) {
  const input = document.getElementById(`buscar-${cat}`);
  const termino = normalizarBusqueda(input ? input.value : '');
  return cache[cat].filter((item) =>
    !termino || normalizarBusqueda(textoBusqueda(item)).includes(termino)
  );
}

function actualizarSeleccionUI(cat) {
  const master = document.getElementById(`seleccionar-todo-${cat}`);
  if (!master) return;
  const visibles = filasVisibles(cat);
  const total = visibles.length;
  const marcados = visibles.filter((item) => seleccion[cat].has(String(item.id))).length;
  master.checked = total > 0 && marcados === total;
  master.indeterminate = marcados > 0 && marcados < total;
}

function configurarSeleccion(cat) {
  const master = document.getElementById(`seleccionar-todo-${cat}`);
  const tbody = document.getElementById(CATEGORIAS[cat].tbody);
  if (master) {
    master.addEventListener('change', () => {
      const visibles = filasVisibles(cat);
      if (master.checked) visibles.forEach((item) => seleccion[cat].add(String(item.id)));
      else visibles.forEach((item) => seleccion[cat].delete(String(item.id)));
      renderizar(cat);
    });
  }
  if (tbody) {
    tbody.addEventListener('change', (e) => {
      const cb = e.target.closest(`.sel-fila[data-cat="${cat}"]`);
      if (!cb) return;
      if (cb.checked) seleccion[cat].add(String(cb.dataset.id));
      else seleccion[cat].delete(String(cb.dataset.id));
      actualizarSeleccionUI(cat);
    });
  }
}

function renderizar(cat) {
  const tbody = document.getElementById(CATEGORIAS[cat].tbody);
  if (!tbody) return;
  const filas = filasVisibles(cat);
  if (!filas.length) {
    const texto = cache[cat].length ? 'Sin resultados' : 'Sin registros';
    tbody.innerHTML = `<tr><td colspan="99" class="vacio">${texto}</td></tr>`;
    actualizarSeleccionUI(cat);
    return;
  }
  tbody.innerHTML = filas.map((item) => filaHTML(cat, item)).join('');
  actualizarSeleccionUI(cat);
}

function configurarBusqueda(cat) {
  const input = document.getElementById(`buscar-${cat}`);
  const boton = document.getElementById(`btn-buscar-${cat}`);
  if (!input || !boton) return;
  input.addEventListener('input', () => renderizar(cat));
  boton.addEventListener('click', () => renderizar(cat));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      renderizar(cat);
    }
  });
}

async function cargar(cat) {
  const cfg = CATEGORIAS[cat];
  const tbody = document.getElementById(cfg.tbody);
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="99" class="vacio">Cargando...</td></tr>';
  try {
    const datos = await api(cfg.endpoint);
    cache[cat] = Array.isArray(datos) ? datos : [];
    const idsValidos = new Set(cache[cat].map((x) => String(x.id)));
    for (const id of Array.from(seleccion[cat])) {
      if (!idsValidos.has(id)) seleccion[cat].delete(id);
    }
    renderizar(cat);
  } catch (error) {
    tbody.innerHTML = '<tr><td colspan="99" class="vacio error">No se pudo cargar</td></tr>';
    mostrarMensaje(error.message, 'error');
  }
}

function abrirCompraGenerada(cat) {
  if (cat !== 'compras') return;
  let idGenerada = '';
  let conAviso = false;
  try {
    idGenerada = sessionStorage.getItem('pedido-compra-generada') || '';
    conAviso = sessionStorage.getItem('mensaje-compra-generada') === '1';
    sessionStorage.removeItem('pedido-compra-generada');
    sessionStorage.removeItem('mensaje-compra-generada');
  } catch {}
  if (!idGenerada && !conAviso) return;
  const item = cache[cat].find((x) => String(x.id) === String(idGenerada));
  if (item) {
    establecerFormulario(cat, true);
    llenarForm(cat, item);
  }
  if (conAviso) abrirModalCompraGenerada();
}

function nombreArchivoDescarga(contentDisposition, fallback) {
  const m = /filename\*?=(?:UTF-8''|"?)([^";]+)/i.exec(contentDisposition || '');
  if (m && m[1]) {
    try { return decodeURIComponent(m[1].replace(/"/g, '').trim()); } catch { return m[1].replace(/"/g, '').trim(); }
  }
  return fallback;
}

async function descargarPDF(cat) {
  const cfg = CATEGORIAS[cat];
  const ids = Array.from(seleccion[cat]);
  const btn = document.getElementById(`btn-pdf-${cat}`);
  if (btn) btn.disabled = true;
  try {
    const resp = await fetch(`${API_BASE}${cfg.endpoint}/pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids })
    });
    if (!resp.ok) {
      let datos = null;
      try { datos = await resp.json(); } catch {}
      throw new Error((datos && datos.error) || 'No se pudo generar el PDF');
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreArchivoDescarga(resp.headers.get('content-disposition'), `${cat}.pdf`);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    mostrarMensaje(ids.length ? 'PDF descargado (seleccionados)' : 'PDF descargado (listado completo)', 'ok');
  } catch (error) {
    mostrarMensaje(error.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function limpiarForm(cat) {
  const cfg = CATEGORIAS[cat];
  const form = document.getElementById(cfg.form);
  if (!form) return;
  form.reset();
  form.querySelector('[name="id"]').value = '';
  if (cat === 'servicios') prellenarCorreosCategoria(cat, form);
  if (cat === 'reservas') {
    limpiarMateriales();
    limpiarCamposReservas(form);
    prellenarCorreoReserva(form);
  }
  if (cat === 'pedidos') {
    quitarEstadoAnteriorPedido(form);
    limpiarCamposCompras(form);
  }
  if (cat === 'compras') {
    limpiarCamposCompras(form);
    actualizarMarcasPendientesCompras(form);
  }
  estadoBotonSubmit(cat, false);
  document.getElementById(`btn-cancelar-${cat}`).classList.add('oculto');
}

function llenarForm(cat, item) {
  const cfg = CATEGORIAS[cat];
  const form = document.getElementById(cfg.form);
  if (!form) return;
  form.querySelector('[name="id"]').value = item.id;
  if (cat === 'pedidos') {
    quitarEstadoAnteriorPedido(form);
    asegurarEstadoAnteriorPedido(form, item.estado);
  }
  for (const campo of cfg.campos) {
    const input = form.querySelector(`[name="${campo}"]`);
    if (input) {
      let valor = item[campo] ?? '';
      if (input.type === 'date' && /^\d{2}\/\d{2}\/\d{4}$/.test(valor)) {
        const [dia, mes, anio] = valor.split('/');
        valor = `${anio}-${mes}-${dia}`;
      }
      input.value = valor;
    }
  }
  if (cat === 'reservas') {
    cargarCamposReservas(form, item);
    cargarMaterialesReserva(item);
  }
  if (cat === 'pedidos') {
    cargarCamposCompras(form, item);
  }
  if (cat === 'compras') {
    cargarCamposCompras(form, item);
    actualizarMarcasPendientesCompras(form);
  }
  estadoBotonSubmit(cat, true);
  document.getElementById(`btn-cancelar-${cat}`).classList.remove('oculto');
  form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function guardar(cat, event) {
  event.preventDefault();
  const cfg = CATEGORIAS[cat];
  const form = event.target;

  // Validaciones específicas por categoría
  if (cat === 'servicios') {
    const numero_solicitud = form.querySelector('input[name="numero_solicitud"]').value.trim();
    const numero_pedido = form.querySelector('input[name="numero_pedido"]').value.trim();
    const proveedor = form.querySelector('input[name="proveedor"]').value.trim();
    const tipo_servicio = form.querySelector('input[name="tipo_servicio"]').value.trim();

    if (!numero_solicitud || !soloLetrasNumeros(numero_solicitud)) {
      mostrarMensaje('Número de Solicitud: solo letras y números', 'error');
      form.querySelector('input[name="numero_solicitud"]').focus();
      return;
    }

    // Número de Pedido: solo letras y números, sin espacios
    if (!numero_pedido || !soloLetrasNumeros(numero_pedido)) {
      mostrarMensaje('Número de Pedido: solo letras y números', 'error');
      form.querySelector('input[name="numero_pedido"]').focus();
      return;
    }

    // Proveedor: letras, números y espacios
    if (!proveedor || !letrasNumerosYEspacios(proveedor)) {
      mostrarMensaje('Proveedor: solo letras, números y espacios', 'error');
      form.querySelector('input[name="proveedor"]').focus();
      return;
    }

    // Tipo de Servicio: letras, números y espacios
    if (!tipo_servicio || !letrasNumerosYEspacios(tipo_servicio)) {
      mostrarMensaje('Tipo de Servicio: solo letras, números y espacios', 'error');
      form.querySelector('input[name="tipo_servicio"]').focus();
      return;
    }
  }

  if (cat === 'compras') {
    const datos_compra = form.querySelector('input[name="datos_compra"]').value.trim();
    const proveedor = form.querySelector('input[name="proveedor"]').value.trim();
    const fecha = form.querySelector('input[name="fecha"]').value.trim();
    const estado = form.querySelector('input[name="estado"]').value.trim();
    const numero_pedido = form.querySelector('input[name="numero_pedido"]').value.trim();
    const tipo = form.querySelector('input[name="tipo"]').value.trim();
    const solicitante = obtenerSolicitanteCompras(form);
    const hiddenSolicitante = form.querySelector('input[name="solicitante"]');
    if (hiddenSolicitante) hiddenSolicitante.value = solicitante;
    if (!fecha) {
      mostrarMensaje('La fecha es obligatoria', 'error');
      form.querySelector('input[name="fecha"]').focus();
      return;
    }
    if (!numero_pedido || !soloLetrasNumeros(numero_pedido)) {
      mostrarMensaje('N° Pedido: solo letras y números', 'error');
      form.querySelector('input[name="numero_pedido"]').focus();
      return;
    }
    if (!tipo || !soloLetrasMayusculas(tipo)) {
      mostrarMensaje('Tipo: solo letras en mayúsculas', 'error');
      form.querySelector('input[name="tipo"]').focus();
      return;
    }
    if (!solicitante) {
      mostrarMensaje('Seleccione o ingrese el solicitante', 'error');
      const select = form.querySelector('select[name="solicitante_select"]');
      if (select && select.value === '__otro__') form.querySelector('input[name="solicitante_otro"]').focus();
      else if (select) select.focus();
      return;
    }
    if (!datos_compra) {
      mostrarMensaje('Datos de la Compra es obligatorio', 'error');
      form.querySelector('input[name="datos_compra"]').focus();
      return;
    }
    if (!proveedor || !letrasNumerosYEspacios(proveedor)) {
      mostrarMensaje('Proveedor: solo letras, números y espacios', 'error');
      form.querySelector('input[name="proveedor"]').focus();
      return;
    }
    if (!estado) {
      mostrarMensaje('El estado es obligatorio', 'error');
      form.querySelector('input[name="estado"]').focus();
      return;
    }
  }

  if (cat === 'reservas') {
    const numero_reserva = form.querySelector('input[name="numero_reserva"]').value.trim();
    const centro_coste = form.querySelector('select[name="centro_coste"]').value.trim();
    const destino = form.querySelector('input[name="destino"]').value.trim();
    const solicitante = obtenerSolicitanteReservas(form);

    if (!solicitante) {
      mostrarMensaje('Seleccione o ingrese el solicitante', 'error');
      const select = form.querySelector('select[name="solicitante_select"]');
      if (select && select.value === '__otro__') form.querySelector('input[name="solicitante_otro"]').focus();
      else if (select) select.focus();
      return;
    }

    // Número de Reserva: solo números
    if (!numero_reserva || !/^\d+$/.test(numero_reserva)) {
      mostrarMensaje('Número de Reserva: solo se permiten números', 'error');
      form.querySelector('input[name="numero_reserva"]').focus();
      return;
    }

    if (!centro_coste) {
      mostrarMensaje('Seleccione un Centro de Coste', 'error');
      form.querySelector('select[name="centro_coste"]').focus();
      return;
    }

    // Destino: letras, números y espacios
    if (!destino || !letrasNumerosYEspacios(destino)) {
      mostrarMensaje('Destino: solo letras, números y espacios', 'error');
      form.querySelector('input[name="destino"]').focus();
      return;
    }
  }

  if (cat === 'pedidos') {
    const numero_pedido = form.querySelector('input[name="numero_pedido"]').value.trim();
    const solicitante = obtenerSolicitanteCompras(form);
    const selectSolicitante = form.querySelector('select[name="solicitante_select"]');
    const tipo_solicitud = form.querySelector('select[name="tipo_solicitud"]').value.trim();

    if (!numero_pedido || !soloLetrasNumeros(numero_pedido)) {
      mostrarMensaje('Número de Solicitud: solo letras y números', 'error');
      form.querySelector('input[name="numero_pedido"]').focus();
      return;
    }
    if (!solicitante || ['__otro__', ''].includes(selectSolicitante?.value)) {
      mostrarMensaje('Seleccione un solicitante', 'error');
      selectSolicitante?.focus();
      return;
    }
    if (!['CP', 'CD'].includes(tipo_solicitud)) {
      mostrarMensaje('Tipo de Solicitud: seleccione CP o CD', 'error');
      form.querySelector('select[name="tipo_solicitud"]').focus();
      return;
    }
  }

  if (cat === 'compras') {
    const solicitante = obtenerSolicitanteCompras(form);
    const selectSolicitante = form.querySelector('select[name="solicitante_select"]');
    if (!solicitante || selectSolicitante?.value === '__otro__' || selectSolicitante?.value === '') {
      mostrarMensaje('Seleccione un solicitante', 'error');
      selectSolicitante?.focus();
      return;
    }
  }

  const fd = new FormData(form);
  const id = fd.get('id');
  const body = {};
  for (const campo of cfg.campos) body[campo] = fd.get(campo);
  if (cat === 'reservas') {
    body.solicitante = obtenerSolicitanteReservas(form);
    const lectura = leerMateriales(form);
    if (lectura.error) {
      mostrarMensaje(lectura.error, 'error');
      return;
    }
    body.materiales = lectura.materiales;
  }
  if (cat === 'pedidos' || cat === 'compras') {
    body.solicitante = obtenerSolicitanteCompras(form);
  }
  const editando = Boolean(id);
  const ruta = editando ? `${cfg.endpoint}/${id}` : cfg.endpoint;
  const metodo = editando ? 'PUT' : 'POST';
  try {
    const respuesta = await api(ruta, { method: metodo, body: JSON.stringify(body) });
    if (cat === 'servicios' && body.correos) {
      localStorage.setItem('ultimosCorreosServicios', body.correos);
    }
    if (cat === 'reservas' && body.correo_liberacion) {
      localStorage.setItem('ultimoCorreoLiberacionReserva', String(body.correo_liberacion).trim());
    }
    if (cat === 'pedidos' && editando && esEstadoFinalizadaPedido(body.estado) &&
        respuesta && respuesta.compra_generada_id != null) {
      try {
        sessionStorage.setItem('entrada-seccion', 'compras');
        sessionStorage.setItem('pedido-compra-generada', String(respuesta.compra_generada_id));
        sessionStorage.setItem('mensaje-compra-generada', '1');
      } catch {}
      window.location.assign('compras.html');
      return;
    }
    establecerFormulario(cat, false);
    limpiarForm(cat);
    mostrarMensaje(editando ? 'Registro actualizado' : 'Registro creado', 'ok');
    await cargar(cat);
  } catch (error) {
    mostrarMensaje(error.message, 'error');
  }
}

async function eliminar(cat, id) {
  if (!confirm('¿Eliminar este registro?')) return;
  try {
    await api(`${CATEGORIAS[cat].endpoint}/${id}`, { method: 'DELETE' });
    const form = document.getElementById(CATEGORIAS[cat].form);
    const idActual = form?.querySelector('[name="id"]')?.value;
    if (String(idActual) === String(id)) cerrarFormulario(cat);
    mostrarMensaje('Registro eliminado', 'ok');
    await cargar(cat);
  } catch (error) {
    mostrarMensaje(error.message, 'error');
  }
}

function normalizarFechaISO(valor) {
  const texto = String(valor ?? '').trim();
  if (!texto) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  const m = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}

function formatearFechaDDMMYYYYdesdeISO(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '—';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function calcularFechaAvisoCliente(fechaBase, cantidad, unidad) {
  const iso = normalizarFechaISO(fechaBase);
  if (!iso) return null;
  const base = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(base.getTime())) return null;
  const resultado = new Date(base);
  const cant = Number(cantidad);
  if (!Number.isInteger(cant) || cant < 1) return null;
  if (unidad === 'dias') resultado.setDate(resultado.getDate() + cant);
  else if (unidad === 'meses') resultado.setMonth(resultado.getMonth() + cant);
  else if (unidad === 'anos') resultado.setFullYear(resultado.getFullYear() + cant);
  else return null;
  const y = resultado.getFullYear();
  const m = String(resultado.getMonth() + 1).padStart(2, '0');
  const d = String(resultado.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function actualizarEtiquetasUnidadAviso() {
  const modal = document.getElementById('modal-aviso');
  if (!modal) return;
  const cantidad = Number(modal.querySelector('#aviso-cantidad')?.value);
  const singular = cantidad === 1;
  const opciones = modal.querySelectorAll('#aviso-unidad option');
  opciones.forEach((op) => {
    if (op.value === 'dias') op.textContent = singular ? 'Día' : 'Días';
    if (op.value === 'meses') op.textContent = singular ? 'Mes' : 'Meses';
    if (op.value === 'anos') op.textContent = singular ? 'Año' : 'Años';
  });
}

function configurarModalAvisoParaCategoria(cat) {
  const modal = document.getElementById('modal-aviso');
  if (!modal) return;
  const esCompra = cat === 'compras';
  const labelUnidad = modal.querySelector('#aviso-unidad')?.closest('label');
  const selectUnidad = modal.querySelector('#aviso-unidad');
  const btnFinalizar = modal.querySelector('#btn-finalizar-aviso-compra');
  if (labelUnidad) {
    labelUnidad.style.display = '';
    const texto = labelUnidad.childNodes[0];
    if (texto && texto.nodeType === Node.TEXT_NODE) texto.textContent = esCompra ? 'Días' : 'Unidad';
  }
  if (selectUnidad) {
    selectUnidad.innerHTML = esCompra
      ? '<option value="dias" selected>Días</option>'
      : '<option value="dias">Días</option><option value="meses">Meses</option><option value="anos" selected>Años</option>';
    selectUnidad.disabled = esCompra;
  }
  if (btnFinalizar) btnFinalizar.classList.toggle('oculto', !esCompra);
}

function actualizarFechaAvisoModal() {
  const modal = document.getElementById('modal-aviso');
  if (!modal) return;
  const cat = modal.querySelector('#aviso-cat')?.value || 'servicios';
  if (cat === 'compras') {
    const selectUnidad = modal.querySelector('#aviso-unidad');
    if (selectUnidad) selectUnidad.value = 'dias';
  }
  actualizarEtiquetasUnidadAviso();
  const fechaBase = modal.dataset.fechaBase || '';
  const cantidad = modal.querySelector('#aviso-cantidad')?.value;
  const unidad = cat === 'compras' ? 'dias' : modal.querySelector('#aviso-unidad')?.value;
  const salida = modal.querySelector('#aviso-fecha-calculada');
  if (!salida) return;
  const iso = calcularFechaAvisoCliente(fechaBase, cantidad, unidad);
  salida.textContent = formatearFechaDDMMYYYYdesdeISO(iso);
}

function abrirModalAviso(cat, item) {
  const modal = document.getElementById('modal-aviso');
  if (!modal || !item) return;
  configurarModalAvisoParaCategoria(cat);
  modal.dataset.fechaBase = item.fecha_referencia || item.fecha_primera_hoja || item.fecha || '';
  modal.querySelector('#aviso-id').value = item.id;
  modal.querySelector('#aviso-cat').value = cat;
  modal.querySelector('#aviso-cantidad').value = item.aviso_cantidad || 1;
  const unidad = cat === 'compras' ? 'dias' : (item.aviso_unidad || 'anos');
  modal.querySelector('#aviso-unidad').value = unidad;
  actualizarFechaAvisoModal();
  modal.classList.remove('oculto');
  modal.focus();
}

function cerrarModalAviso() {
  const modal = document.getElementById('modal-aviso');
  if (modal) modal.classList.add('oculto');
}

async function guardarAviso(event) {
  event.preventDefault();
  const form = event.target;
  const fd = new FormData(form);
  const id = fd.get('aviso-id');
  const cat = fd.get('aviso-cat') || 'servicios';
  const cantidad = Number(fd.get('cantidad'));
  const unidad = cat === 'compras' ? 'dias' : String(fd.get('unidad'));
  if (!Number.isInteger(cantidad) || cantidad < 1) {
    mostrarMensaje('Ingrese un número entero mayor que cero', 'error');
    return;
  }
  if (cat === 'compras') {
    if (unidad !== 'dias') {
      mostrarMensaje('Seleccione días', 'error');
      return;
    }
  } else if (!['dias', 'meses', 'anos'].includes(unidad)) {
    mostrarMensaje('Seleccione días, meses o años', 'error');
    return;
  }
  try {
    await api(`/api/${cat}/${id}/aviso`, { method: 'PUT', body: JSON.stringify({ cantidad, unidad }) });
    cerrarModalAviso();
    mostrarMensaje('Aviso guardado', 'ok');
    await cargar(cat);
  } catch (error) {
    mostrarMensaje(error.message, 'error');
  }
}

async function finalizarAvisoCompra() {
  const modal = document.getElementById('modal-aviso');
  if (!modal) return;
  const id = modal.querySelector('#aviso-id')?.value;
  const cat = modal.querySelector('#aviso-cat')?.value;
  if (cat !== 'compras' || !id) return;
  try {
    await api(`/api/compras/${id}/finalizar-aviso`, { method: 'PUT', body: JSON.stringify({}) });
    cerrarModalAviso();
    mostrarMensaje('Compra finalizada', 'ok');
    await cargar('compras');
  } catch (error) {
    mostrarMensaje(error.message, 'error');
  }
}

function configurarModalAviso() {
  const modal = document.getElementById('modal-aviso');
  const form = document.getElementById('form-aviso');
  if (!modal || !form) return;
  form.addEventListener('submit', guardarAviso);
  document.getElementById('btn-cerrar-aviso').addEventListener('click', cerrarModalAviso);
  document.getElementById('btn-finalizar-aviso-compra')?.addEventListener('click', finalizarAvisoCompra);
  modal.addEventListener('click', (e) => { if (e.target === modal) cerrarModalAviso(); });
  modal.querySelector('#aviso-cantidad')?.addEventListener('input', actualizarFechaAvisoModal);
  modal.querySelector('#aviso-unidad')?.addEventListener('change', actualizarFechaAvisoModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('oculto')) cerrarModalAviso();
  });
}

function abrirModalCompraGenerada() {
  const modal = document.getElementById('modal-compra-generada');
  if (!modal) return;
  modal.classList.remove('oculto');
  modal.focus();
}

function cerrarModalCompraGenerada() {
  const modal = document.getElementById('modal-compra-generada');
  if (modal) modal.classList.add('oculto');
}

function configurarModalCompraGenerada() {
  const modal = document.getElementById('modal-compra-generada');
  if (!modal) return;
  document.getElementById('btn-cerrar-modal-compra-generada')?.addEventListener('click', cerrarModalCompraGenerada);
  document.getElementById('btn-ok-compra-generada')?.addEventListener('click', cerrarModalCompraGenerada);
  modal.addEventListener('click', (e) => { if (e.target === modal) cerrarModalCompraGenerada(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('oculto')) cerrarModalCompraGenerada();
  });
}

function abrirModalCerrar() {
  const modal = document.getElementById('modal-cerrar');
  if (!modal) return;
  modal.classList.remove('oculto');
  modal.focus();
}

function cerrarModalCerrar() {
  const modal = document.getElementById('modal-cerrar');
  if (modal) modal.classList.add('oculto');
}

async function salirApp() {
  cerrarModalCerrar();
  const app = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (app && typeof app.exitApp === 'function') {
    try { await app.exitApp(); return; } catch {}
  }
  try { window.close(); } catch {}
  setTimeout(() => {
    alert('El navegador no permite cerrar la pestaña automáticamente.');
    window.location.href = 'index.html';
  }, 150);
}

function configurarCerrar() {
  const boton = document.getElementById('btn-cerrar-app');
  const modal = document.getElementById('modal-cerrar');
  if (!boton || !modal) return;
  boton.addEventListener('click', abrirModalCerrar);
  document.getElementById('btn-cerrar-modal-cerrar').addEventListener('click', cerrarModalCerrar);
  document.getElementById('btn-confirmar-cerrar').addEventListener('click', salirApp);
  modal.addEventListener('click', (e) => { if (e.target === modal) cerrarModalCerrar(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('oculto')) cerrarModalCerrar();
  });
}

function configurarEntradaInicio() {
  const pagina = document.body.dataset.page || 'inicio';
  try {
    if (sessionStorage.getItem('entrada-seccion') === pagina) {
      sessionStorage.removeItem('entrada-seccion');
      document.body.classList.add('entrada-seccion');
    }
  } catch {}
  document.querySelectorAll('.enlace-pie[data-pagina]').forEach((el) => {
    el.addEventListener('click', () => {
      const destino = el.dataset.pagina;
      if (!destino) return;
      try { sessionStorage.setItem('entrada-seccion', destino); } catch {}
    });
  });
  document.querySelectorAll('.logo-header-link').forEach((el) => {
    el.addEventListener('click', () => {
      try { sessionStorage.setItem('entrada-seccion', 'inicio'); } catch {}
    });
  });
}

let ternicaFijadoPorClick = false;
let ternicaTimerCierre = null;

function abrirModalTernica(fijar = false) {
  clearTimeout(ternicaTimerCierre);
  const modal = document.getElementById('modal-ternica');
  if (!modal) return;
  if (fijar) ternicaFijadoPorClick = true;
  modal.classList.remove('oculto');
  modal.focus();
}

function cerrarModalTernica() {
  clearTimeout(ternicaTimerCierre);
  const modal = document.getElementById('modal-ternica');
  if (modal) modal.classList.add('oculto');
  const lente = document.querySelector('.lupa-lente');
  if (lente) lente.classList.remove('visible');
  const fechaLente = document.querySelector('.lupa-fecha');
  if (fechaLente) fechaLente.hidden = true;
  ternicaFijadoPorClick = false;
}

function configurarLupaNombres() {
  const modal = document.getElementById('modal-ternica');
  if (!modal) return;
  const lente = document.createElement('div');
  lente.className = 'lupa-lente';
  lente.setAttribute('aria-hidden', 'true');
  const imagenLente = document.createElement('img');
  imagenLente.alt = '';
  lente.appendChild(imagenLente);
  const fechaLente = document.createElement('span');
  fechaLente.className = 'lupa-fecha';
  fechaLente.hidden = true;
  lente.appendChild(fechaLente);
  document.body.appendChild(lente);

  const zoom = 4;
  const FECHAS_LUPA = {
    'Diego Lutzen': '16 de Octubre',
    'Luis Conde': '31 de Enero',
    'Fernando Saracho': '17 de Septiembre',
    'Lester Regalado': '02 de Febrero',
    'Domingo Balbuena': '22 de Diciembre',
    'Leonardo Menendez': '13 de Mayo',
    'Facundo Fernández': '16 de Marzo',
    'Roberto Silva': '12 de Julio',
    'Andrea Bermudez': '31 de Diciembre' // TEMPORAL prueba de aviso; original: '09 de Abril'
  };
  let tokenLupa = 0;

  // Precarga las imágenes de la lupa para que al pasar de una foto a otra
  // no se alcance a mostrar la imagen anterior mientras carga la nueva.
  modal.querySelectorAll('.nombre-imagen').forEach((img) => {
    const src = img.dataset.lupa || img.currentSrc || img.src;
    if (!src) return;
    const precarga = new Image();
    precarga.src = src;
    if (precarga.decode) precarga.decode().catch(() => {});
  });

  modal.querySelectorAll('.nombre-imagen').forEach((img) => {
    const nombre = (img.closest('.nombre-item')?.querySelector('span')?.textContent || '').trim();
    const fecha = FECHAS_LUPA[nombre] || '';
    const mover = (e) => {
      const rect = img.getBoundingClientRect();
      const diametro = lente.offsetWidth;
      const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      lente.style.left = `${e.clientX - diametro / 2}px`;
      lente.style.top = `${e.clientY - diametro / 2}px`;
      imagenLente.style.left = `${diametro / 2 - x * rect.width * zoom}px`;
      imagenLente.style.top = `${diametro / 2 - y * rect.height * zoom}px`;
    };

    img.addEventListener('mouseenter', (e) => {
      const src = img.dataset.lupa || img.currentSrc || img.src;
      const rect = img.getBoundingClientRect();
      const token = ++tokenLupa;
      if (fecha) {
        fechaLente.textContent = fecha;
        fechaLente.hidden = false;
      } else {
        fechaLente.textContent = '';
        fechaLente.hidden = true;
      }

      // Oculta la lupa mientras carga la imagen correspondiente a esta foto.
      lente.classList.remove('visible');
      lente.style.visibility = 'hidden';
      imagenLente.src = src;
      imagenLente.style.width = `${rect.width * zoom}px`;
      imagenLente.style.height = `${rect.height * zoom}px`;

      const listo = imagenLente.decode
        ? imagenLente.decode().catch(() => {})
        : Promise.resolve();

      listo.then(() => {
        if (token !== tokenLupa) return;
        mover(e);
        lente.style.visibility = '';
        lente.classList.add('visible');
      });
    });

    img.addEventListener('mousemove', mover);
    img.addEventListener('mouseleave', () => {
      tokenLupa += 1;
      lente.classList.remove('visible');
      lente.style.visibility = 'hidden';
      fechaLente.hidden = true;
    });
  });
}

function esAPK() {
  const capacitor = window.Capacitor;
  return Boolean(
    capacitor &&
    typeof capacitor.getPlatform === 'function' &&
    capacitor.getPlatform() === 'android'
  );
}

function aplicarVistaTernicaAPK(modal) {
  document.body.classList.add('apk-legado');

  const titulo = modal.querySelector('.modal-titulo-con-icono');
  const icono = titulo && titulo.querySelector('.modal-icono');
  const h2 = titulo && titulo.querySelector('h2');
  if (icono && h2) titulo.insertBefore(icono, h2);

  const textoExtra = modal.querySelector('.modal-icono-con-texto');
  if (textoExtra) textoExtra.remove();

  const fotos = {
    'Diego Lutzen': 'persona-diego-lutzen.jpg',
    'Luis Conde': 'persona-luis-conde.jpg',
    'Fernando Saracho': 'persona-fernando-saracho.jpg',
    'Lester Regalado': 'persona-lester-regalado.jpg'
  };
  modal.querySelectorAll('.nombre-item').forEach((item) => {
    const nombre = item.querySelector('span');
    const imagen = item.querySelector('.nombre-imagen');
    const clave = nombre ? nombre.textContent.trim() : '';
    if (nombre && imagen && fotos[clave]) {
      imagen.src = fotos[clave];
      imagen.dataset.lupa = fotos[clave].replace('.jpg', '-foto.jpg');
    }
  });
}

function configurarTernica() {
  const boton = document.getElementById('btn-ternica');
  const modal = document.getElementById('modal-ternica');
  if (!boton || !modal) return;
  boton.addEventListener('click', (e) => {
    e.stopPropagation();
    abrirModalTernica(true);
  });
  boton.addEventListener('mouseenter', () => abrirModalTernica());
  boton.addEventListener('mouseleave', () => {
    if (ternicaFijadoPorClick) return;
    clearTimeout(ternicaTimerCierre);
    ternicaTimerCierre = setTimeout(cerrarModalTernica, 150);
  });
  document.getElementById('btn-cerrar-modal-ternica').addEventListener('click', cerrarModalTernica);
  document.addEventListener('click', (e) => {
    if (modal.classList.contains('oculto')) return;
    if (e.target.closest('#modal-ternica .modal-tarjeta') || e.target.closest('#btn-ternica')) return;
    cerrarModalTernica();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('oculto')) cerrarModalTernica();
  });
  if (esAPK()) aplicarVistaTernicaAPK(modal);
  else configurarLupaNombres();
}

function prellenarCorreosCategoria(cat, form) {
  if (!form) return;
  const textarea = form.querySelector('[name="correos"]');
  if (!textarea || textarea.value.trim()) return;
  const ultimo = (cache[cat] || []).find((s) => s && s.correos);
  const key = `ultimosCorreos${cat.charAt(0).toUpperCase() + cat.slice(1)}`;
  const guardados = localStorage.getItem(key);
  const valor = (ultimo && ultimo.correos) || guardados || '';
  if (valor) {
    textarea.value = valor;
    localStorage.setItem(key, valor);
  }
}

function prellenarCorreoReserva(form) {
  if (!form) return;
  const input = form.querySelector('[name="correo_liberacion"]');
  if (!input || input.value.trim()) return;
  const ultimo = (cache.reservas || []).find((r) => r && r.correo_liberacion);
  const guardado = localStorage.getItem('ultimoCorreoLiberacionReserva');
  const valor = (ultimo && ultimo.correo_liberacion) || guardado || '';
  if (valor) input.value = valor;
}

function configurarCamposServicios(form) {
  const numeroSolicitud = form.querySelector('input[name="numero_solicitud"]');
  const numeroPedido = form.querySelector('input[name="numero_pedido"]');
  [numeroSolicitud, numeroPedido].forEach((input) => {
    if (!input) return;
    input.addEventListener('input', () => {
      const limpio = input.value.replace(/[^A-Za-z0-9]/g, '');
      if (limpio !== input.value) input.value = limpio;
    });
  });
}

const SOLICITANTES_PEDIDOS = ['Fernando Saracho', 'Lester Regalado'];
let solicitantesComprasCache = [];

async function cargarSolicitantesCompras() {
  const datos = await api('/api/compras/solicitantes');
  solicitantesComprasCache = Array.isArray(datos) ? datos : [];
  return solicitantesComprasCache;
}

function poblarSelectSolicitantesCompras(form, valorSeleccionado = '') {
  const select = form?.querySelector('select[name="solicitante_select"]');
  if (!select) return;
  const valor = (valorSeleccionado || '').trim();
  select.innerHTML = '';
  const base = document.createElement('option');
  base.value = '';
  base.textContent = 'Seleccionar...';
  base.disabled = true;
  base.hidden = true;
  select.appendChild(base);
  for (const item of solicitantesComprasCache) {
    const nombre = String(item.nombre || '').trim();
    if (!nombre) continue;
    const opt = document.createElement('option');
    opt.value = nombre;
    opt.textContent = nombre;
    opt.dataset.id = String(item.id || '');
    opt.dataset.correo = item.correo || '';
    select.appendChild(opt);
  }
  const optOtro = document.createElement('option');
  optOtro.value = '__otro__';
  optOtro.textContent = 'Otro';
  select.appendChild(optOtro);

  if (valor && !Array.from(select.options).some((o) => o.value === valor)) {
    const opt = document.createElement('option');
    opt.value = valor;
    opt.textContent = valor;
    select.insertBefore(opt, optOtro);
  }
  select.value = valor || '';
}

function renderizarSolicitantesComprasModal() {
  const cont = document.getElementById('lista-solicitantes-compras');
  if (!cont) return;
  cont.innerHTML = '';
  if (!solicitantesComprasCache.length) {
    const vacio = document.createElement('p');
    vacio.className = 'mensaje-vacio-solicitantes';
    vacio.textContent = 'No hay solicitantes guardados.';
    cont.appendChild(vacio);
    return;
  }
  for (const item of solicitantesComprasCache) {
    const fila = document.createElement('div');
    fila.className = 'solicitante-guardado-item';
    fila.dataset.id = String(item.id);
    const datos = document.createElement('div');
    datos.className = 'solicitante-guardado-datos';
    const nombre = document.createElement('strong');
    nombre.textContent = item.nombre || '';
    const correo = document.createElement('span');
    correo.textContent = item.correo || '';
    datos.append(nombre, correo);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-secundario btn-icono btn-eliminar-solicitante';
    btn.dataset.id = String(item.id);
    btn.title = 'Eliminar';
    btn.setAttribute('aria-label', `Eliminar ${item.nombre || 'solicitante'}`);
    btn.innerHTML = ICONOS.eliminar;
    fila.append(datos, btn);
    cont.appendChild(fila);
  }
}

function obtenerSolicitanteCompras(form) {
  const select = form.querySelector('select[name="solicitante_select"]');
  const hidden = form.querySelector('input[name="solicitante"]');
  const valor = ((select && select.value && select.value !== '__otro__') ? select.value : (hidden ? hidden.value : '')).trim();
  if (hidden) hidden.value = valor;
  return valor;
}

function sincronizarSolicitanteCompras(form) {
  const select = form.querySelector('select[name="solicitante_select"]');
  const hidden = form.querySelector('input[name="solicitante"]');
  if (!select) return;
  if (select.value === '__otro__') {
    const actual = (hidden?.value || '').trim();
    poblarSelectSolicitantesCompras(form, actual);
    abrirModalSolicitanteCompra(form);
    return;
  }
  if (hidden) hidden.value = (select.value || '').trim();
}

function cargarCamposCompras(form, item) {
  const valor = (item && item.solicitante) ? String(item.solicitante).trim() : '';
  const hidden = form.querySelector('input[name="solicitante"]');
  if (hidden) hidden.value = valor;
  poblarSelectSolicitantesCompras(form, valor);
}

function limpiarCamposCompras(form) {
  const hidden = form.querySelector('input[name="solicitante"]');
  const otro = form.querySelector('input[name="solicitante_otro"]');
  if (hidden) hidden.value = '';
  if (otro) otro.value = '';
  poblarSelectSolicitantesCompras(form, '');
}

async function refrescarSolicitantesComprasUI(form, valorSeleccionado) {
  await cargarSolicitantesCompras();
  const valor = (valorSeleccionado !== undefined)
    ? valorSeleccionado
    : (form?.querySelector('input[name="solicitante"]')?.value || '').trim();
  if (form) poblarSelectSolicitantesCompras(form, valor);
  renderizarSolicitantesComprasModal();
  return valor;
}

async function abrirModalSolicitanteCompra(form) {
  const modal = document.getElementById('modal-solicitante-compra');
  const formModal = document.getElementById('form-solicitante-compra');
  if (!modal || !formModal) return;
  formModal.reset();
  modal.classList.remove('oculto');
  modal.dataset.targetForm = form?.id || 'form-compras';
  try {
    await cargarSolicitantesCompras();
    renderizarSolicitantesComprasModal();
  } catch (error) {
    mostrarMensaje(error.message || 'No se pudieron cargar los solicitantes', 'error');
  }
  const nombre = document.getElementById('nuevo-solicitante-nombre');
  if (nombre) nombre.focus();
}

function cerrarModalSolicitanteCompra(revertir = true) {
  const modal = document.getElementById('modal-solicitante-compra');
  const formModal = document.getElementById('form-solicitante-compra');
  if (!modal) return;
  if (revertir) {
    const form = document.getElementById(modal.dataset.targetForm || 'form-compras');
    const select = form?.querySelector('select[name="solicitante_select"]');
    if (select) {
      const actual = (form?.querySelector('input[name="solicitante"]')?.value || '').trim();
      poblarSelectSolicitantesCompras(form, actual);
    }
  }
  modal.classList.add('oculto');
  delete modal.dataset.targetForm;
  if (formModal) formModal.reset();
}

function configurarModalSolicitanteCompra() {
  const modal = document.getElementById('modal-solicitante-compra');
  const formModal = document.getElementById('form-solicitante-compra');
  const btnCerrar = document.getElementById('btn-cerrar-solicitante-compra');
  const lista = document.getElementById('lista-solicitantes-compras');
  if (!modal || !formModal) return;

  btnCerrar?.addEventListener('click', () => cerrarModalSolicitanteCompra(true));
  modal.addEventListener('click', (e) => { if (e.target === modal) cerrarModalSolicitanteCompra(true); });
  modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); cerrarModalSolicitanteCompra(true); }
  });

  formModal.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nombre = (document.getElementById('nuevo-solicitante-nombre')?.value || '').trim();
    const correo = (document.getElementById('nuevo-solicitante-correo')?.value || '').trim();
    if (!nombre) { mostrarMensaje('Ingrese el nombre del solicitante', 'error'); return; }
    const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo);
    if (!emailOk) { mostrarMensaje('Ingrese un correo válido', 'error'); return; }
    try {
      const item = await api('/api/compras/solicitantes', {
        method: 'POST',
        body: JSON.stringify({ nombre, correo })
      });
      const form = document.getElementById(modal.dataset.targetForm || 'form-compras');
      await cargarSolicitantesCompras();
      if (form) {
        poblarSelectSolicitantesCompras(form, item.nombre);
        const hidden = form.querySelector('input[name="solicitante"]');
        if (hidden) hidden.value = item.nombre;
      }
      renderizarSolicitantesComprasModal();
      formModal.reset();
      document.getElementById('nuevo-solicitante-nombre')?.focus();
      mostrarMensaje('Solicitante guardado', 'ok');
    } catch (error) {
      mostrarMensaje(error.message || 'No se pudo guardar el solicitante', 'error');
    }
  });

  if (lista) {
    lista.addEventListener('click', async (e) => {
      const btn = e.target.closest('.btn-eliminar-solicitante');
      if (!btn) return;
      const id = btn.dataset.id;
      if (!id) return;
      try {
        await api(`/api/compras/solicitantes/${id}`, { method: 'DELETE' });
        const form = document.getElementById(modal.dataset.targetForm || 'form-compras');
        const seleccionado = (form?.querySelector('input[name="solicitante"]')?.value || '').trim();
        await cargarSolicitantesCompras();
        const sigueExistiendo = solicitantesComprasCache.some((s) => String(s.nombre || '').trim() === seleccionado);
        const nuevoValor = sigueExistiendo ? seleccionado : '';
        if (form) {
          poblarSelectSolicitantesCompras(form, nuevoValor);
          const hidden = form.querySelector('input[name="solicitante"]');
          if (hidden) hidden.value = nuevoValor;
        }
        renderizarSolicitantesComprasModal();
        mostrarMensaje('Solicitante eliminado', 'ok');
      } catch (error) {
        mostrarMensaje(error.message || 'No se pudo eliminar el solicitante', 'error');
      }
    });
  }
}

function configurarCamposCompras(form) {
  const select = form.querySelector('select[name="solicitante_select"]');
  if (select) {
    select.addEventListener('change', () => sincronizarSolicitanteCompras(form));
  }
  const numeroPedido = form.querySelector('input[name="numero_pedido"]');
  if (numeroPedido) {
    numeroPedido.addEventListener('input', () => {
      const limpio = numeroPedido.value.replace(/[^A-Za-z0-9]/g, '');
      if (limpio !== numeroPedido.value) numeroPedido.value = limpio;
    });
  }
  const tipo = form.querySelector('input[name="tipo"]');
  if (tipo) {
    tipo.addEventListener('input', () => {
      const limpio = tipo.value.toUpperCase().replace(/[^A-ZÁÉÍÓÚÜÑ]/g, '');
      if (limpio !== tipo.value) tipo.value = limpio;
    });
  }
  poblarSelectSolicitantesCompras(form, '');
  cargarSolicitantesCompras()
    .then(() => {
      const actual = (form.querySelector('input[name="solicitante"]')?.value || '').trim();
      poblarSelectSolicitantesCompras(form, actual);
      renderizarSolicitantesComprasModal();
    })
    .catch(() => {});
}

function configurarMarcasPendientesCompras(form) {
  actualizarMarcasPendientesCompras(form);
  form.querySelectorAll('input:not([type="hidden"]), select, textarea').forEach((campo) => {
    campo.addEventListener('input', () => actualizarMarcaPendiente(campo));
    campo.addEventListener('change', () => actualizarMarcaPendiente(campo));
  });
}

function configurarCamposPedidos(form) {
  configurarCamposCompras(form);
}

const UNIDADES_MEDIDA = [
  ['Unidad', ['u', 'docena']],
  ['Longitud', ['mm', 'cm', 'm', 'km']],
  ['Peso', ['g', 'kg', 'tonelada']],
  ['Volumen', ['mL', 'L', 'm³', 'galón']],
  ['Superficie', ['cm²', 'm²']],
  ['Empaque', ['caja', 'paquete', 'bolsa', 'rollo']]
];

function opcionesUnidadHTML() {
  const grupos = UNIDADES_MEDIDA.map(([grupo, unidades]) =>
    `<optgroup label="${escapar(grupo)}">${unidades.map((u) => `<option value="${escapar(u)}">${escapar(u)}</option>`).join('')}</optgroup>`
  ).join('');
  return `${grupos}<option value="__otra__">Otra…</option>`;
}

function unidadEnCatalogo(unidad) {
  return UNIDADES_MEDIDA.some(([, unidades]) => unidades.includes(unidad));
}

function crearFilaMaterial(datos = {}) {
  const fila = document.createElement('div');
  fila.className = 'material-fila';
  fila.innerHTML = `
    <label class="material-cantidad">Cantidad
      <input type="number" name="material_cantidad" step="0.001" min="0" inputmode="decimal" required>
    </label>
    <label class="material-unidad">Unidad
      <select name="material_unidad" required>${opcionesUnidadHTML()}</select>
      <input type="text" name="material_unidad_otra" class="entrada-otra-unidad oculto" maxlength="30" placeholder="Otra unidad">
    </label>
    <label class="material-descripcion">Descripción
      <input type="text" name="material_descripcion" required>
    </label>
    <label class="material-codigo">Código
      <input type="text" name="material_codigo" required>
    </label>
    <button type="button" class="btn-accion btn-icono btn-quitar-material" title="Eliminar material" aria-label="Eliminar material">${ICONOS.eliminar}</button>
  `;

  const cantidad = fila.querySelector('[name="material_cantidad"]');
  const select = fila.querySelector('[name="material_unidad"]');
  const otra = fila.querySelector('[name="material_unidad_otra"]');
  const descripcion = fila.querySelector('[name="material_descripcion"]');
  const codigo = fila.querySelector('[name="material_codigo"]');

  const unidad = datos.unidad || 'u';
  const esOtra = !unidadEnCatalogo(unidad);
  cantidad.value = datos.cantidad != null ? datos.cantidad : '';
  select.value = esOtra ? '__otra__' : unidad;
  if (esOtra) {
    otra.value = unidad;
    otra.classList.remove('oculto');
  }
  descripcion.value = datos.descripcion || '';
  codigo.value = datos.codigo || '';

  select.addEventListener('change', () => {
    const mostrar = select.value === '__otra__';
    otra.classList.toggle('oculto', !mostrar);
    if (mostrar) otra.focus();
    else otra.value = '';
  });

  return fila;
}

function actualizarBotonesQuitarMaterial() {
  const filas = document.querySelectorAll('#lista-materiales .material-fila');
  filas.forEach((fila) => {
    const boton = fila.querySelector('.btn-quitar-material');
    if (boton) boton.disabled = filas.length <= 1;
  });
}

function agregarMaterial(datos, enfocar = false) {
  const lista = document.getElementById('lista-materiales');
  if (!lista) return;
  const fila = crearFilaMaterial(datos);
  lista.appendChild(fila);
  actualizarBotonesQuitarMaterial();
  if (enfocar) {
    fila.scrollIntoView({ behavior: 'smooth', block: 'center' });
    fila.querySelector('[name="material_cantidad"]')?.focus({ preventScroll: true });
  }
}

function limpiarMateriales() {
  const lista = document.getElementById('lista-materiales');
  if (!lista) return;
  lista.innerHTML = '';
  agregarMaterial();
}

function cargarMaterialesReserva(item) {
  const lista = document.getElementById('lista-materiales');
  if (!lista) return;
  lista.innerHTML = '';
  const materiales = Array.isArray(item.materiales) && item.materiales.length
    ? item.materiales
    : [{}];
  materiales.forEach((material) => agregarMaterial(material));
  actualizarBotonesQuitarMaterial();
}

function leerMateriales(form) {
  const filas = form.querySelectorAll('#lista-materiales .material-fila');
  const materiales = [];
  for (const fila of filas) {
    const cantidadTexto = fila.querySelector('[name="material_cantidad"]').value.trim().replace(',', '.');
    const selectUnidad = fila.querySelector('[name="material_unidad"]');
    let unidad = selectUnidad.value;
    if (unidad === '__otra__') {
      unidad = fila.querySelector('[name="material_unidad_otra"]').value.trim();
    }
    const descripcion = fila.querySelector('[name="material_descripcion"]').value.trim();
    const codigo = fila.querySelector('[name="material_codigo"]').value.trim();

    if (!cantidadTexto && !descripcion && !codigo && !unidad) continue;

    const cantidad = Number(cantidadTexto);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      return { error: 'Cada material debe tener una cantidad mayor que cero' };
    }
    if (!unidad) return { error: 'Seleccione o escriba la unidad de cada material' };
    if (unidad.length > 30) return { error: 'La unidad no puede superar 30 caracteres' };
    if (!descripcion) return { error: 'La descripción de cada material es obligatoria' };
    if (!codigo) return { error: 'El código de cada material es obligatorio' };
    materiales.push({ cantidad, unidad, descripcion, codigo });
  }
  if (!materiales.length) return { error: 'Agregue al menos un material' };
  return { materiales };
}

function obtenerSolicitanteReservas(form) {
  const select = form.querySelector('select[name="solicitante_select"]');
  const otro = form.querySelector('input[name="solicitante_otro"]');
  const hidden = form.querySelector('input[name="solicitante"]');
  if (!select) return (hidden ? hidden.value : '').trim();
  let valor = select.value;
  if (valor === '__otro__') valor = (otro ? otro.value : '').trim();
  valor = (valor || '').trim();
  if (hidden) hidden.value = valor;
  return valor;
}

function sincronizarSolicitanteReservas(form) {
  const select = form.querySelector('select[name="solicitante_select"]');
  const otro = form.querySelector('input[name="solicitante_otro"]');
  const hidden = form.querySelector('input[name="solicitante"]');
  if (!select) return;
  const esOtro = select.value === '__otro__';
  if (otro) {
    otro.classList.toggle('oculto', !esOtro);
    otro.required = esOtro;
    if (!esOtro) otro.value = '';
  }
  if (hidden) hidden.value = obtenerSolicitanteReservas(form);
}

function cargarCamposReservas(form, item) {
  const select = form.querySelector('select[name="solicitante_select"]');
  const otro = form.querySelector('input[name="solicitante_otro"]');
  const hidden = form.querySelector('input[name="solicitante"]');
  const valor = (item && item.solicitante) ? String(item.solicitante).trim() : '';
  if (hidden) hidden.value = valor;
  if (!select) return;
  if (!valor) {
    select.value = '';
    if (otro) { otro.value = ''; otro.classList.add('oculto'); otro.required = false; }
    return;
  }
  if (SOLICITANTES_PEDIDOS.includes(valor)) {
    select.value = valor;
    if (otro) { otro.value = ''; otro.classList.add('oculto'); otro.required = false; }
  } else {
    select.value = '__otro__';
    if (otro) { otro.value = valor; otro.classList.remove('oculto'); otro.required = true; }
  }
}

function limpiarCamposReservas(form) {
  const select = form.querySelector('select[name="solicitante_select"]');
  const otro = form.querySelector('input[name="solicitante_otro"]');
  const hidden = form.querySelector('input[name="solicitante"]');
  if (select) select.value = '';
  if (otro) { otro.value = ''; otro.classList.add('oculto'); otro.required = false; }
  if (hidden) hidden.value = '';
}

function configurarCamposReservas(form) {
  const numeroReserva = form.querySelector('input[name="numero_reserva"]');
  const destino = form.querySelector('input[name="destino"]');
  const selectSolicitante = form.querySelector('select[name="solicitante_select"]');

  if (numeroReserva) {
    numeroReserva.addEventListener('input', () => {
      const limpio = numeroReserva.value.replace(/\D/g, '');
      if (limpio !== numeroReserva.value) numeroReserva.value = limpio;
    });
  }

  if (destino) {
    destino.addEventListener('input', () => {
      const limpio = destino.value.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9\s]/g, '');
      if (limpio !== destino.value) destino.value = limpio;
    });
  }

  if (selectSolicitante) {
    selectSolicitante.addEventListener('change', () => sincronizarSolicitanteReservas(form));
  }

  const btnAgregar = document.getElementById('btn-agregar-material');
  if (btnAgregar) btnAgregar.addEventListener('click', () => agregarMaterial(undefined, true));

  const lista = document.getElementById('lista-materiales');
  if (lista) {
    lista.addEventListener('click', (e) => {
      const boton = e.target.closest('.btn-quitar-material');
      if (!boton) return;
      const filas = lista.querySelectorAll('.material-fila');
      if (filas.length <= 1) return;
      boton.closest('.material-fila').remove();
      actualizarBotonesQuitarMaterial();
    });
  }

  limpiarMateriales();
  limpiarCamposReservas(form);
}

function configurarCategoria(cat) {
  const cfg = CATEGORIAS[cat];
  const form = document.getElementById(cfg.form);
  if (!form) return;
  limitarFechas(form);
  establecerFormulario(cat, false);
  if (cat === 'servicios') configurarCamposServicios(form);
  if (cat === 'reservas') configurarCamposReservas(form);
  if (cat === 'pedidos') configurarCamposPedidos(form);
  if (cat === 'compras') configurarCamposCompras(form);
  if (cat === 'compras') configurarMarcasPendientesCompras(form);
  form.addEventListener('submit', (e) => guardar(cat, e));
  const cancelar = document.getElementById(`btn-cancelar-${cat}`);
  if (cancelar) cancelar.addEventListener('click', () => cerrarFormulario(cat));
  const btnFormulario = document.getElementById(`btn-formulario-${cat}`);
  if (btnFormulario) {
    btnFormulario.addEventListener('click', () => {
      const abierto = !form.classList.contains('oculto');
      if (abierto) cerrarFormulario(cat);
      else abrirFormularioNuevo(cat);
    });
  }
  configurarBusqueda(cat);
  configurarSeleccion(cat);
  const btnPdf = document.getElementById(`btn-pdf-${cat}`);
  if (btnPdf) btnPdf.addEventListener('click', () => descargarPDF(cat));
  if (cat === 'servicios') prellenarCorreosCategoria(cat, form);
  if (cat === 'reservas') prellenarCorreoReserva(form);

  document.addEventListener('click', (e) => {
    const editar = e.target.closest(`.btn-editar[data-cat="${cat}"]`);
    const borrar = e.target.closest(`.btn-eliminar[data-cat="${cat}"]`);
    if (editar) {
      const item = cache[cat].find((x) => String(x.id) === String(editar.dataset.id));
      if (item) {
        establecerFormulario(cat, true);
        llenarForm(cat, item);
      }
    }
    if (borrar) eliminar(cat, borrar.dataset.id);
    if (cat === 'servicios' || cat === 'compras') {
      const aviso = e.target.closest(`.btn-aviso[data-cat="${cat}"]`);
      if (aviso) {
        const item = cache[cat].find((x) => String(x.id) === String(aviso.dataset.id));
        if (item) abrirModalAviso(cat, item);
      }
    }
  });

  cargar(cat).then(() => {
    if (cat === 'servicios') prellenarCorreosCategoria(cat, form);
    if (cat === 'compras') abrirCompraGenerada(cat);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  const pagina = document.body.dataset.page || 'inicio';
  iconizarBotonesEstaticos();
  iconizarPie();
  configurarCerrar();
  configurarEntradaInicio();
  configurarTernica();
  if (CATEGORIAS[pagina]) configurarCategoria(pagina);
  if (pagina === 'servicios' || pagina === 'compras') configurarModalAviso();
  if (pagina === 'compras') configurarModalCompraGenerada();
  if (pagina === 'compras' || pagina === 'pedidos') configurarModalSolicitanteCompra();
  ocultarCarga();
});

window.addEventListener('load', ocultarCarga);
setTimeout(ocultarCarga, 6000);

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
