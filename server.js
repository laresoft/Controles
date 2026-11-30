const express = require('express');
const path = require('path');
const { Pool, types } = require('pg');
require('dotenv').config();

const DATABASE_URL = process.env.DATABASE_URL || '';
if (!/^postgres(?:ql)?:\/\//i.test(DATABASE_URL)) {
  console.error('DATABASE_URL no válida: copia la cadena pooled de Neon; debe empezar con postgresql:// (no https:// ni controles.example.com).');
  process.exit(1);
}

const app = express();
const port = process.env.PORT || 3000;
const APP_URL = process.env.APP_URL || 'https://controles.example.com';
const PAQUETE_ANDROID = 'com.controles.app';
const HUELLA_APK = process.env.APK_SHA256 || '';

types.setTypeParser(1700, (v) => (v === null ? null : Number));

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false }
});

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

function normalizarTexto(valor) {
  if (valor === undefined || valor === null) return '';
  return String(valor).trim();
}

function normalizarFecha(valor) {
  const texto = normalizarTexto(valor);
  if (!texto) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
  return texto;
}

const SELECT_SERVICIO = `id, numero_pedido, proveedor, tipo_servicio,
  TO_CHAR(fecha_primera_hoja, 'YYYY-MM-DD') AS fecha_primera_hoja,
  TO_CHAR(aviso_fecha, 'YYYY-MM-DD') AS aviso_fecha,
  aviso_cantidad, aviso_unidad, creado_en`;

function calcularFechaAviso(fecha, cantidad, unidad) {
  if (!fecha) return null;
  const [anio, mes, dia] = String(fecha).split('-').map(Number);
  if (!anio || !mes || !dia) return null;
  const base = new Date(anio, mes - 1, dia);
  if (Number.isNaN(base.getTime())) return null;

  let anioFinal = anio;
  let mesFinal = mes - 1;
  let diaFinal = dia;
  if (unidad === 'dias') {
    base.setDate(base.getDate() + cantidad);
    anioFinal = base.getFullYear();
    mesFinal = base.getMonth();
    diaFinal = base.getDate();
  } else if (unidad === 'meses') {
    mesFinal += cantidad;
    diaFinal = Math.min(dia, new Date(anioFinal, mesFinal + 1, 0).getDate());
  } else if (unidad === 'anos') {
    anioFinal += cantidad;
    diaFinal = Math.min(dia, new Date(anioFinal, mesFinal + 1, 0).getDate());
  } else {
    return null;
  }
  return `${anioFinal}-${String(mesFinal + 1).padStart(2, '0')}-${String(diaFinal).padStart(2, '0')}`;
}

async function inicializarDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS servicios (
      id BIGSERIAL PRIMARY KEY,
      numero_pedido TEXT NOT NULL,
      proveedor TEXT NOT NULL,
      tipo_servicio TEXT NOT NULL,
      fecha_primera_hoja DATE,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS reservas (
      id BIGSERIAL PRIMARY KEY,
      fecha DATE,
      numero_reserva TEXT NOT NULL,
      centro_coste TEXT NOT NULL,
      destino TEXT NOT NULL,
      descripcion_material TEXT NOT NULL,
      codigo TEXT NOT NULL,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS pedidos (
      id BIGSERIAL PRIMARY KEY,
      fecha DATE,
      numero_pedido TEXT NOT NULL,
      solicitante TEXT NOT NULL,
      tipo_solicitud TEXT NOT NULL,
      descripcion TEXT NOT NULL,
      estado TEXT NOT NULL,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE servicios ADD COLUMN IF NOT EXISTS aviso_fecha DATE;
    ALTER TABLE servicios ADD COLUMN IF NOT EXISTS aviso_cantidad INTEGER;
    ALTER TABLE servicios ADD COLUMN IF NOT EXISTS aviso_unidad TEXT;
  `);
}

function manejarError(res, error, mensaje = 'Error interno del servidor') {
  console.error(error);
  res.status(500).json({ error: mensaje });
}

app.get('/api/salud', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, app: 'Controles', url: APP_URL, db: 'ok' });
  } catch (error) {
    res.status(500).json({ ok: false, app: 'Controles', url: APP_URL, db: 'error' });
  }
});

// Servicios
app.get('/api/servicios', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${SELECT_SERVICIO} FROM servicios ORDER BY id DESC`
    );
    res.json(rows);
  } catch (error) { manejarError(res, error); }
});

app.post('/api/servicios', async (req, res) => {
  const numero_pedido = normalizarTexto(req.body.numero_pedido);
  const proveedor = normalizarTexto(req.body.proveedor);
  const tipo_servicio = normalizarTexto(req.body.tipo_servicio);
  const fecha_primera_hoja = normalizarFecha(req.body.fecha_primera_hoja);
  if (!numero_pedido || !proveedor || !tipo_servicio) {
    return res.status(400).json({ error: 'Número de Pedido, Proveedor y Tipo de Servicio son obligatorios' });
  }
  if (req.body.fecha_primera_hoja && !fecha_primera_hoja) {
    return res.status(400).json({ error: 'Fecha primera hoja de servicio inválida' });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO servicios (numero_pedido, proveedor, tipo_servicio, fecha_primera_hoja)
       VALUES ($1,$2,$3,$4)
       RETURNING ${SELECT_SERVICIO}`,
      [numero_pedido, proveedor, tipo_servicio, fecha_primera_hoja]
    );
    res.status(201).json(rows[0]);
  } catch (error) { manejarError(res, error); }
});

app.put('/api/servicios/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  const numero_pedido = normalizarTexto(req.body.numero_pedido);
  const proveedor = normalizarTexto(req.body.proveedor);
  const tipo_servicio = normalizarTexto(req.body.tipo_servicio);
  const fecha_primera_hoja = normalizarFecha(req.body.fecha_primera_hoja);
  if (!numero_pedido || !proveedor || !tipo_servicio) {
    return res.status(400).json({ error: 'Número de Pedido, Proveedor y Tipo de Servicio son obligatorios' });
  }
  if (req.body.fecha_primera_hoja && !fecha_primera_hoja) {
    return res.status(400).json({ error: 'Fecha primera hoja de servicio inválida' });
  }
  try {
    const { rows: actuales } = await pool.query(
      `SELECT aviso_fecha, aviso_cantidad, aviso_unidad FROM servicios WHERE id=$1`, [id]
    );
    if (!actuales.length) return res.status(404).json({ error: 'Servicio no encontrado' });
    const actual = actuales[0];
    const avisoFecha = actual.aviso_cantidad && actual.aviso_unidad
      ? calcularFechaAviso(fecha_primera_hoja, actual.aviso_cantidad, actual.aviso_unidad)
      : actual.aviso_fecha;
    const { rows } = await pool.query(
      `UPDATE servicios SET numero_pedido=$1, proveedor=$2, tipo_servicio=$3, fecha_primera_hoja=$4, aviso_fecha=$5
       WHERE id=$6
       RETURNING ${SELECT_SERVICIO}`,
      [numero_pedido, proveedor, tipo_servicio, fecha_primera_hoja, avisoFecha, id]
    );
    res.json(rows[0]);
  } catch (error) { manejarError(res, error); }
});

app.put('/api/servicios/:id/aviso', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  const cantidad = Number(req.body.cantidad);
  const unidad = normalizarTexto(req.body.unidad);
  if (!Number.isInteger(cantidad) || cantidad < 1) {
    return res.status(400).json({ error: 'La cantidad debe ser un número entero mayor que cero' });
  }
  if (!['dias', 'meses', 'anos'].includes(unidad)) {
    return res.status(400).json({ error: 'Unidad inválida' });
  }
  try {
    const { rows: actuales } = await pool.query(
      `SELECT TO_CHAR(fecha_primera_hoja, 'YYYY-MM-DD') AS fecha_primera_hoja FROM servicios WHERE id=$1`, [id]
    );
    if (!actuales.length) return res.status(404).json({ error: 'Servicio no encontrado' });
    const avisoFecha = calcularFechaAviso(actuales[0].fecha_primera_hoja, cantidad, unidad);
    if (!avisoFecha) {
      return res.status(400).json({ error: 'El servicio no tiene una fecha de primera hoja válida' });
    }
    const { rows } = await pool.query(
      `UPDATE servicios SET aviso_fecha=$1, aviso_cantidad=$2, aviso_unidad=$3
       WHERE id=$4
       RETURNING ${SELECT_SERVICIO}`,
      [avisoFecha, cantidad, unidad, id]
    );
    res.json(rows[0]);
  } catch (error) { manejarError(res, error); }
});

app.delete('/api/servicios/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  try {
    const { rowCount } = await pool.query('DELETE FROM servicios WHERE id=$1', [id]);
    if (!rowCount) return res.status(404).json({ error: 'Servicio no encontrado' });
    res.status(204).end();
  } catch (error) { manejarError(res, error); }
});

// Reservas
app.get('/api/reservas', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, TO_CHAR(fecha,'YYYY-MM-DD') AS fecha, numero_reserva, centro_coste, destino,
              descripcion_material, codigo, creado_en
       FROM reservas ORDER BY id DESC`
    );
    res.json(rows);
  } catch (error) { manejarError(res, error); }
});

app.post('/api/reservas', async (req, res) => {
  const fecha = normalizarFecha(req.body.fecha);
  const numero_reserva = normalizarTexto(req.body.numero_reserva);
  const centro_coste = normalizarTexto(req.body.centro_coste);
  const destino = normalizarTexto(req.body.destino);
  const descripcion_material = normalizarTexto(req.body.descripcion_material);
  const codigo = normalizarTexto(req.body.codigo);
  if (!numero_reserva || !centro_coste || !destino || !descripcion_material || !codigo) {
    return res.status(400).json({ error: 'Número de Reserva, Centro de Coste, Destino, Descripción Material y Código son obligatorios' });
  }
  if (req.body.fecha && !fecha) return res.status(400).json({ error: 'Fecha inválida' });
  try {
    const { rows } = await pool.query(
      `INSERT INTO reservas (fecha, numero_reserva, centro_coste, destino, descripcion_material, codigo)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, TO_CHAR(fecha,'YYYY-MM-DD') AS fecha, numero_reserva, centro_coste, destino,
                 descripcion_material, codigo, creado_en`,
      [fecha, numero_reserva, centro_coste, destino, descripcion_material, codigo]
    );
    res.status(201).json(rows[0]);
  } catch (error) { manejarError(res, error); }
});

app.put('/api/reservas/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  const fecha = normalizarFecha(req.body.fecha);
  const numero_reserva = normalizarTexto(req.body.numero_reserva);
  const centro_coste = normalizarTexto(req.body.centro_coste);
  const destino = normalizarTexto(req.body.destino);
  const descripcion_material = normalizarTexto(req.body.descripcion_material);
  const codigo = normalizarTexto(req.body.codigo);
  if (!numero_reserva || !centro_coste || !destino || !descripcion_material || !codigo) {
    return res.status(400).json({ error: 'Número de Reserva, Centro de Coste, Destino, Descripción Material y Código son obligatorios' });
  }
  if (req.body.fecha && !fecha) return res.status(400).json({ error: 'Fecha inválida' });
  try {
    const { rows } = await pool.query(
      `UPDATE reservas SET fecha=$1, numero_reserva=$2, centro_coste=$3, destino=$4, descripcion_material=$5, codigo=$6
       WHERE id=$7
       RETURNING id, TO_CHAR(fecha,'YYYY-MM-DD') AS fecha, numero_reserva, centro_coste, destino,
                 descripcion_material, codigo, creado_en`,
      [fecha, numero_reserva, centro_coste, destino, descripcion_material, codigo, id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Reserva no encontrada' });
    res.json(rows[0]);
  } catch (error) { manejarError(res, error); }
});

app.delete('/api/reservas/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  try {
    const { rowCount } = await pool.query('DELETE FROM reservas WHERE id=$1', [id]);
    if (!rowCount) return res.status(404).json({ error: 'Reserva no encontrada' });
    res.status(204).end();
  } catch (error) { manejarError(res, error); }
});

// Pedidos
app.get('/api/pedidos', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, TO_CHAR(fecha,'YYYY-MM-DD') AS fecha, numero_pedido, solicitante, tipo_solicitud,
              descripcion, estado, creado_en
       FROM pedidos ORDER BY id DESC`
    );
    res.json(rows);
  } catch (error) { manejarError(res, error); }
});

app.post('/api/pedidos', async (req, res) => {
  const fecha = normalizarFecha(req.body.fecha);
  const numero_pedido = normalizarTexto(req.body.numero_pedido);
  const solicitante = normalizarTexto(req.body.solicitante);
  const tipo_solicitud = normalizarTexto(req.body.tipo_solicitud);
  const descripcion = normalizarTexto(req.body.descripcion);
  const estado = normalizarTexto(req.body.estado);
  if (!numero_pedido || !solicitante || !tipo_solicitud || !descripcion || !estado) {
    return res.status(400).json({ error: 'Número de Pedido, Solicitante, Tipo de Solicitud, Descripción y Estado son obligatorios' });
  }
  if (req.body.fecha && !fecha) return res.status(400).json({ error: 'Fecha inválida' });
  try {
    const { rows } = await pool.query(
      `INSERT INTO pedidos (fecha, numero_pedido, solicitante, tipo_solicitud, descripcion, estado)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, TO_CHAR(fecha,'YYYY-MM-DD') AS fecha, numero_pedido, solicitante, tipo_solicitud,
                 descripcion, estado, creado_en`,
      [fecha, numero_pedido, solicitante, tipo_solicitud, descripcion, estado]
    );
    res.status(201).json(rows[0]);
  } catch (error) { manejarError(res, error); }
});

app.put('/api/pedidos/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  const fecha = normalizarFecha(req.body.fecha);
  const numero_pedido = normalizarTexto(req.body.numero_pedido);
  const solicitante = normalizarTexto(req.body.solicitante);
  const tipo_solicitud = normalizarTexto(req.body.tipo_solicitud);
  const descripcion = normalizarTexto(req.body.descripcion);
  const estado = normalizarTexto(req.body.estado);
  if (!numero_pedido || !solicitante || !tipo_solicitud || !descripcion || !estado) {
    return res.status(400).json({ error: 'Número de Pedido, Solicitante, Tipo de Solicitud, Descripción y Estado son obligatorios' });
  }
  if (req.body.fecha && !fecha) return res.status(400).json({ error: 'Fecha inválida' });
  try {
    const { rows } = await pool.query(
      `UPDATE pedidos SET fecha=$1, numero_pedido=$2, solicitante=$3, tipo_solicitud=$4, descripcion=$5, estado=$6
       WHERE id=$7
       RETURNING id, TO_CHAR(fecha,'YYYY-MM-DD') AS fecha, numero_pedido, solicitante, tipo_solicitud,
                 descripcion, estado, creado_en`,
      [fecha, numero_pedido, solicitante, tipo_solicitud, descripcion, estado, id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Pedido no encontrado' });
    res.json(rows[0]);
  } catch (error) { manejarError(res, error); }
});

app.delete('/api/pedidos/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  try {
    const { rowCount } = await pool.query('DELETE FROM pedidos WHERE id=$1', [id]);
    if (!rowCount) return res.status(404).json({ error: 'Pedido no encontrado' });
    res.status(204).end();
  } catch (error) { manejarError(res, error); }
});

inicializarDb()
  .then(() => {
    const urlPublica = process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`;
    app.listen(port, '0.0.0.0', () => {
      console.log(`Controles escuchando en ${urlPublica}`);
    });
  })
  .catch((error) => {
    console.error('No se pudo inicializar la base de datos:', error.message);
    process.exit(1);
  });
