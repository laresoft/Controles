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

function textoPlazo(cantidad, unidad) {
  const n = Number(cantidad) || 0;
  const nombres = { dias: ['día', 'días'], meses: ['mes', 'meses'], anos: ['año', 'años'] };
  const opciones = nombres[unidad] || nombres.anos;
  return `${n} ${opciones[n === 1 ? 0 : 1]}`;
}

const CATEGORIAS = {
  servicios: {
    endpoint: '/api/servicios',
    tbody: 'tbody-servicios',
    form: 'form-servicios',
    campos: ['numero_pedido', 'proveedor', 'tipo_servicio', 'fecha_primera_hoja'],
    columnas: ['numero_pedido', 'proveedor', 'tipo_servicio', 'fecha_primera_hoja']
  },
  reservas: {
    endpoint: '/api/reservas',
    tbody: 'tbody-reservas',
    form: 'form-reservas',
    campos: ['fecha', 'numero_reserva', 'centro_coste', 'destino', 'descripcion_material', 'codigo'],
    columnas: ['fecha', 'numero_reserva', 'centro_coste', 'destino', 'descripcion_material', 'codigo']
  },
  pedidos: {
    endpoint: '/api/pedidos',
    tbody: 'tbody-pedidos',
    form: 'form-pedidos',
    campos: ['fecha', 'numero_pedido', 'solicitante', 'tipo_solicitud', 'descripcion', 'estado'],
    columnas: ['fecha', 'numero_pedido', 'solicitante', 'tipo_solicitud', 'descripcion', 'estado']
  }
};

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

function filaHTML(cat, item) {
  const celdas = CATEGORIAS[cat].columnas
    .map((col) => `<td data-label="${escapar(col)}">${escapar(item[col] ?? '')}</td>`)
    .join('');
  const celdaAviso = cat === 'servicios'
    ? `<td data-label="Aviso">${item.aviso_fecha
        ? `${escapar(item.aviso_fecha)} · ${escapar(textoPlazo(item.aviso_cantidad, item.aviso_unidad))}`
        : '—'}</td>`
    : '';
  const botonAviso = cat === 'servicios'
    ? `<button type="button" class="btn-accion btn-aviso" data-cat="servicios" data-id="${item.id}">Avisos</button>`
    : '';
  return `<tr>
    ${celdas}
    ${celdaAviso}
    <td class="acciones-tabla">
      <button type="button" class="btn-accion btn-editar" data-cat="${cat}" data-id="${item.id}">Editar</button>
      <button type="button" class="btn-accion btn-eliminar" data-cat="${cat}" data-id="${item.id}">Eliminar</button>
      ${botonAviso}
    </td>
  </tr>`;
}

const cache = { servicios: [], reservas: [], pedidos: [] };

async function cargar(cat) {
  const cfg = CATEGORIAS[cat];
  const tbody = document.getElementById(cfg.tbody);
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="99" class="vacio">Cargando...</td></tr>';
  try {
    const datos = await api(cfg.endpoint);
    cache[cat] = Array.isArray(datos) ? datos : [];
    if (!cache[cat].length) {
      tbody.innerHTML = '<tr><td colspan="99" class="vacio">Sin registros</td></tr>';
      return;
    }
    tbody.innerHTML = cache[cat].map((item) => filaHTML(cat, item)).join('');
  } catch (error) {
    tbody.innerHTML = '<tr><td colspan="99" class="vacio error">No se pudo cargar</td></tr>';
    mostrarMensaje(error.message, 'error');
  }
}

function limpiarForm(cat) {
  const cfg = CATEGORIAS[cat];
  const form = document.getElementById(cfg.form);
  if (!form) return;
  form.reset();
  form.querySelector('[name="id"]').value = '';
  document.getElementById(`btn-submit-${cat}`).textContent = 'Guardar';
  document.getElementById(`btn-cancelar-${cat}`).classList.add('oculto');
}

function llenarForm(cat, item) {
  const cfg = CATEGORIAS[cat];
  const form = document.getElementById(cfg.form);
  if (!form) return;
  form.querySelector('[name="id"]').value = item.id;
  for (const campo of cfg.campos) {
    const input = form.querySelector(`[name="${campo}"]`);
    if (input) input.value = item[campo] ?? '';
  }
  document.getElementById(`btn-submit-${cat}`).textContent = 'Actualizar';
  document.getElementById(`btn-cancelar-${cat}`).classList.remove('oculto');
  form.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function guardar(cat, event) {
  event.preventDefault();
  const cfg = CATEGORIAS[cat];
  const form = event.target;
  for (const input of form.querySelectorAll('input[type="date"]')) {
    if (!input.value) {
      mostrarMensaje('La fecha es obligatoria', 'error');
      input.focus();
      return;
    }
    if (input.value > fechaLocalHoy()) {
      mostrarMensaje('La fecha no puede ser posterior a la actual', 'error');
      input.focus();
      return;
    }
  }
  const fd = new FormData(form);
  const id = fd.get('id');
  const body = {};
  for (const campo of cfg.campos) body[campo] = fd.get(campo);
  const editando = Boolean(id);
  const ruta = editando ? `${cfg.endpoint}/${id}` : cfg.endpoint;
  const metodo = editando ? 'PUT' : 'POST';
  try {
    await api(ruta, { method: metodo, body: JSON.stringify(body) });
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
    mostrarMensaje('Registro eliminado', 'ok');
    await cargar(cat);
  } catch (error) {
    mostrarMensaje(error.message, 'error');
  }
}

function abrirModalAviso(item) {
  const modal = document.getElementById('modal-aviso');
  if (!modal || !item) return;
  modal.querySelector('#aviso-id').value = item.id;
  modal.querySelector('#aviso-cantidad').value = item.aviso_cantidad || 1;
  modal.querySelector('#aviso-unidad').value = item.aviso_unidad || 'anos';
  modal.classList.remove('oculto');
  modal.querySelector('#aviso-cantidad').focus();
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
  const cantidad = Number(fd.get('cantidad'));
  const unidad = String(fd.get('unidad'));
  if (!Number.isInteger(cantidad) || cantidad < 1) {
    mostrarMensaje('Ingrese un número entero mayor que cero', 'error');
    return;
  }
  if (!['dias', 'meses', 'anos'].includes(unidad)) {
    mostrarMensaje('Seleccione días, meses o años', 'error');
    return;
  }
  try {
    await api(`/api/servicios/${id}/aviso`, { method: 'PUT', body: JSON.stringify({ cantidad, unidad }) });
    cerrarModalAviso();
    mostrarMensaje('Aviso guardado', 'ok');
    await cargar('servicios');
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
  document.getElementById('btn-cancelar-aviso').addEventListener('click', cerrarModalAviso);
  modal.addEventListener('click', (e) => { if (e.target === modal) cerrarModalAviso(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('oculto')) cerrarModalAviso();
  });
}

function configurarCategoria(cat) {
  const cfg = CATEGORIAS[cat];
  const form = document.getElementById(cfg.form);
  if (!form) return;
  limitarFechas(form);
  form.addEventListener('submit', (e) => guardar(cat, e));
  const cancelar = document.getElementById(`btn-cancelar-${cat}`);
  if (cancelar) cancelar.addEventListener('click', () => limpiarForm(cat));

  document.addEventListener('click', (e) => {
    const editar = e.target.closest(`.btn-editar[data-cat="${cat}"]`);
    const borrar = e.target.closest(`.btn-eliminar[data-cat="${cat}"]`);
    if (editar) {
      const item = cache[cat].find((x) => String(x.id) === String(editar.dataset.id));
      if (item) llenarForm(cat, item);
    }
    if (borrar) eliminar(cat, borrar.dataset.id);
    if (cat === 'servicios') {
      const aviso = e.target.closest('.btn-aviso[data-cat="servicios"]');
      if (aviso) {
        const item = cache.servicios.find((x) => String(x.id) === String(aviso.dataset.id));
        if (item) abrirModalAviso(item);
      }
    }
  });

  cargar(cat);
}

document.addEventListener('DOMContentLoaded', () => {
  const pagina = document.body.dataset.page || 'inicio';
  if (CATEGORIAS[pagina]) configurarCategoria(pagina);
  if (pagina === 'servicios') configurarModalAviso();
  ocultarCarga();
});

window.addEventListener('load', ocultarCarga);
setTimeout(ocultarCarga, 6000);

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
