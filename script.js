const API_BASE = (window.location.protocol === 'http:' || window.location.protocol === 'https:')
  ? ''
  : 'http://localhost:3000';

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
  return `<tr>
    ${celdas}
    <td class="acciones-tabla">
      <button type="button" class="btn-accion btn-editar" data-cat="${cat}" data-id="${item.id}">Editar</button>
      <button type="button" class="btn-accion btn-eliminar" data-cat="${cat}" data-id="${item.id}">Eliminar</button>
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

function configurarCategoria(cat) {
  const cfg = CATEGORIAS[cat];
  const form = document.getElementById(cfg.form);
  if (!form) return;
  form.addEventListener('submit', (e) => guardar(cat, e));
  const cancelar = document.getElementById(`btn-cancelar-${cat}`);
  if (cancelar) cancelar.addEventListener('click', () => limpiarForm(cat));
  const recargar = document.querySelector(`.btn-recargar[data-cargar="${cat}"]`);
  if (recargar) recargar.addEventListener('click', () => cargar(cat));

  document.addEventListener('click', (e) => {
    const editar = e.target.closest(`.btn-editar[data-cat="${cat}"]`);
    const borrar = e.target.closest(`.btn-eliminar[data-cat="${cat}"]`);
    if (editar) {
      const item = cache[cat].find((x) => String(x.id) === String(editar.dataset.id));
      if (item) llenarForm(cat, item);
    }
    if (borrar) eliminar(cat, borrar.dataset.id);
  });

  cargar(cat);
}

document.addEventListener('DOMContentLoaded', () => {
  const pagina = document.body.dataset.page || 'inicio';
  if (CATEGORIAS[pagina]) configurarCategoria(pagina);
  ocultarCarga();
});

window.addEventListener('load', ocultarCarga);
setTimeout(ocultarCarga, 6000);

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
