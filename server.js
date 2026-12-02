const express = require('express');
const path = require('path');
const { Pool, types } = require('pg');
const nodemailer = require('nodemailer');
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
  TO_CHAR(fecha_primera_hoja, 'DD/MM/YYYY') AS fecha_primera_hoja,
  TO_CHAR(aviso_fecha, 'DD/MM/YYYY') AS aviso_fecha,
  aviso_cantidad, aviso_unidad, aviso_correo, correos, contador_dias, aviso_enviado_en, creado_en`;

function parsearFechaISO(fecha) {
  if (!fecha) return null;
  let f = String(fecha).trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(f)) {
    const [dia, mes, anio] = f.split('/').map(Number);
    if (!anio || !mes || !dia) return null;
    f = `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  }
  const [anio, mes, dia] = f.split('-').map(Number);
  if (!anio || !mes || !dia) return null;
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function calcularContadorDias(fechaAviso, fechaBase = new Date()) {
  const fin = parsearFechaISO(fechaAviso);
  if (!fin) return null;
  const base = fechaBase instanceof Date ? fechaBase : new Date(fechaBase);
  if (Number.isNaN(base.getTime())) return null;
  const inicioUTC = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate());
  return Math.round((fin.getTime() - inicioUTC) / (1000 * 60 * 60 * 24));
}

function conContadorActual(servicio) {
  return { ...servicio, contador_dias: calcularContadorDias(servicio.aviso_fecha) };
}

function calcularFechaAviso(fecha, cantidad, unidad) {
  if (!fecha) return null;
  const base = parsearFechaISO(fecha);
  if (!base) return null;
  const anio = base.getUTCFullYear();
  const mes = base.getUTCMonth() + 1;
  const dia = base.getUTCDate();
  const resultado = new Date(base.getTime());

  if (unidad === 'dias') {
    resultado.setUTCDate(resultado.getUTCDate() + cantidad);
  } else if (unidad === 'meses') {
    const totalMeses = (mes - 1) + cantidad;
    const anioFinal = anio + Math.floor(totalMeses / 12);
    const mesFinal = ((totalMeses % 12) + 12) % 12;
    const ultimoDia = new Date(Date.UTC(anioFinal, mesFinal + 1, 0)).getUTCDate();
    resultado.setUTCFullYear(anioFinal, mesFinal, Math.min(dia, ultimoDia));
  } else if (unidad === 'anos') {
    const anioFinal = anio + cantidad;
    const ultimoDia = new Date(Date.UTC(anioFinal, mes, 0)).getUTCDate();
    resultado.setUTCFullYear(anioFinal, mes - 1, Math.min(dia, ultimoDia));
  } else {
    return null;
  }
  const y = resultado.getUTCFullYear();
  const m = String(resultado.getUTCMonth() + 1).padStart(2, '0');
  const d = String(resultado.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function inicializarDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS servicios (
      id BIGSERIAL PRIMARY KEY,
      numero_pedido TEXT NOT NULL,
      proveedor TEXT NOT NULL,
      tipo_servicio TEXT NOT NULL,
      fecha_primera_hoja DATE,
      aviso_fecha DATE,
      aviso_cantidad INTEGER,
      aviso_unidad TEXT,
      aviso_correo TEXT,
      correos TEXT,
      contador_dias INTEGER,
      aviso_enviado_en TIMESTAMPTZ,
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
    ALTER TABLE servicios ADD COLUMN IF NOT EXISTS aviso_correo TEXT;
    ALTER TABLE servicios ADD COLUMN IF NOT EXISTS correos TEXT;
    ALTER TABLE servicios ADD COLUMN IF NOT EXISTS contador_dias INTEGER;
    ALTER TABLE servicios ADD COLUMN IF NOT EXISTS aviso_enviado_en TIMESTAMPTZ;
    UPDATE servicios
    SET contador_dias = (aviso_fecha - CURRENT_DATE)
    WHERE aviso_fecha IS NOT NULL;
  `);
}

function manejarError(res, error, mensaje = 'Error interno del servidor') {
  console.error(error);
  res.status(500).json({ error: mensaje });
}

function normalizarCorreos(valor) {
  return String(valor || '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
    .join(', ');
}

function obtenerConfigCorreo() {
  const resendApiKey = process.env.RESEND_API_KEY;
  const sendgridApiKey = process.env.SENDGRID_API_KEY;
  const smtpHost = process.env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || process.env.MAIL_FROM || smtpUser || process.env.RESEND_FROM || process.env.SENDGRID_FROM;
  if (resendApiKey) return { proveedor: 'resend', from: from || process.env.RESEND_FROM };
  if (sendgridApiKey) return { proveedor: 'sendgrid', from: from || process.env.SENDGRID_FROM };
  if (smtpHost && smtpUser && smtpPass) return { proveedor: 'smtp', from: from || smtpUser };
  return null;
}

function crearTransportadorCorreo() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!host || !user || !pass) return null;
  return nodemailer.createTransport({
    host,
    port,
    secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465,
    auth: { user, pass },
    connectionTimeout: Number(process.env.SMTP_CONNECTION_TIMEOUT || 10000),
    greetingTimeout: Number(process.env.SMTP_GREETING_TIMEOUT || 10000),
    socketTimeout: Number(process.env.SMTP_SOCKET_TIMEOUT || 15000)
  });
}

async function enviarPorResend({ from, to, subject, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ from, to: to.split(',').map((c) => c.trim()).filter(Boolean), subject, text })
  });
  if (!resp.ok) {
    let detalle = '';
    try { detalle = JSON.stringify(await resp.json()); } catch {}
    throw new Error(`Resend ${resp.status}${detalle ? ': ' + detalle : ''}`);
  }
}

async function enviarPorSendGrid({ from, to, subject, text }) {
  const apiKey = process.env.SENDGRID_API_KEY;
  const personalizations = [{ to: to.split(',').map((email) => ({ email: email.trim() })).filter((d) => d.email) }];
  const resp = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      personalizations,
      from: { email: from },
      subject,
      content: [{ type: 'text/plain', value: text }]
    })
  });
  if (!resp.ok) {
    let detalle = '';
    try { detalle = await resp.text(); } catch {}
    throw new Error(`SendGrid ${resp.status}${detalle ? ': ' + detalle : ''}`);
  }
}

async function enviarAvisoServicio(servicio) {
  const destinatarios = normalizarCorreos(servicio.correos || servicio.aviso_correo);
  if (!destinatarios) return { enviado: false, motivo: 'sin_correos' };
  const config = obtenerConfigCorreo();
  if (!config) {
    console.warn(`Aviso de servicio ${servicio.id} vencido, pero no hay proveedor de correo configurado.`);
    return { enviado: false, motivo: 'correo_no_configurado', destinatarios };
  }
  const from = config.from || process.env.SMTP_USER;
  if (!from) return { enviado: false, motivo: 'falta_remitente', destinatarios };
  const asunto = `Aviso vencido - Servicio ${servicio.numero_pedido || servicio.id}`;
  const texto = [
    'El contador de aviso llegó a 0 días.',
    `Número de pedido: ${servicio.numero_pedido || ''}`,
    `Proveedor: ${servicio.proveedor || ''}`,
    `Tipo de servicio: ${servicio.tipo_servicio || ''}`,
    `Fecha 1ª hoja: ${servicio.fecha_primera_hoja || ''}`,
    `Fecha aviso: ${servicio.aviso_fecha || ''}`,
  ].join('\n');

  if (config.proveedor === 'resend') {
    await enviarPorResend({ from, to: destinatarios, subject: asunto, text: texto });
  } else if (config.proveedor === 'sendgrid') {
    await enviarPorSendGrid({ from, to: destinatarios, subject: asunto, text: texto });
  } else {
    const transportador = crearTransportadorCorreo();
    if (!transportador) return { enviado: false, motivo: 'smtp_no_configurado', destinatarios };
    await transportador.sendMail({ from, to: destinatarios, subject: asunto, text: texto });
  }

  await pool.query('UPDATE servicios SET aviso_enviado_en = NOW() WHERE id = $1 AND aviso_enviado_en IS NULL', [servicio.id]);
  return { enviado: true, destinatarios, proveedor: config.proveedor };
}

async function revisarAvisosVencidos() {
  try {
    const { rows } = await pool.query(`
      SELECT ${SELECT_SERVICIO}
      FROM servicios
      WHERE aviso_fecha IS NOT NULL
        AND aviso_enviado_en IS NULL
        AND aviso_fecha <= CURRENT_DATE
        AND COALESCE(NULLIF(correos, ''), NULLIF(aviso_correo, '')) IS NOT NULL
      ORDER BY id DESC
    `);
    for (const servicio of rows) {
      try {
        await enviarAvisoServicio(servicio);
      } catch (error) {
        console.error(`No se pudo enviar aviso del servicio ${servicio.id}:`, error.message);
      }
    }
  } catch (error) {
    console.error('Error revisando avisos vencidos:', error.message);
  }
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
    res.json(rows.map(conContadorActual));
  } catch (error) { manejarError(res, error); }
});

app.post('/api/servicios', async (req, res) => {
  const numero_pedido = normalizarTexto(req.body.numero_pedido);
  const proveedor = normalizarTexto(req.body.proveedor);
  const tipo_servicio = normalizarTexto(req.body.tipo_servicio);
  const fecha_primera_hoja = normalizarFecha(req.body.fecha_primera_hoja);
  const correos = normalizarTexto(req.body.correos || '').split(',').map(c => c.trim()).filter(c => c).join(', ');
  if (!numero_pedido || !proveedor || !tipo_servicio) {
    return res.status(400).json({ error: 'Número de Pedido, Proveedor y Tipo de Servicio son obligatorios' });
  }
  if (!fecha_primera_hoja) {
    return res.status(400).json({ error: 'Fecha primera hoja de servicio obligatoria o inválida' });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO servicios (numero_pedido, proveedor, tipo_servicio, fecha_primera_hoja, correos)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING ${SELECT_SERVICIO}`,
      [numero_pedido, proveedor, tipo_servicio, fecha_primera_hoja, correos || null]
    );
    res.status(201).json(conContadorActual(rows[0]));
  } catch (error) { manejarError(res, error); }
});

app.put('/api/servicios/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  const numero_pedido = normalizarTexto(req.body.numero_pedido);
  const proveedor = normalizarTexto(req.body.proveedor);
  const tipo_servicio = normalizarTexto(req.body.tipo_servicio);
  const fecha_primera_hoja = normalizarFecha(req.body.fecha_primera_hoja);
  const correos = normalizarTexto(req.body.correos || '').split(',').map(c => c.trim()).filter(c => c).join(', ');
  if (!numero_pedido || !proveedor || !tipo_servicio) {
    return res.status(400).json({ error: 'Número de Pedido, Proveedor y Tipo de Servicio son obligatorios' });
  }
  if (!fecha_primera_hoja) {
    return res.status(400).json({ error: 'Fecha primera hoja de servicio obligatoria o inválida' });
  }
  try {
    const { rows: actuales } = await pool.query(
      `SELECT aviso_fecha, aviso_cantidad, aviso_unidad, aviso_correo FROM servicios WHERE id=$1`, [id]
    );
    if (!actuales.length) return res.status(404).json({ error: 'Servicio no encontrado' });
    const actual = actuales[0];
    const avisoFecha = actual.aviso_cantidad && actual.aviso_unidad
      ? calcularFechaAviso(fecha_primera_hoja, actual.aviso_cantidad, actual.aviso_unidad)
      : actual.aviso_fecha;
    const contadorDias = calcularContadorDias(avisoFecha);
    const { rows } = await pool.query(
      `UPDATE servicios SET numero_pedido=$1, proveedor=$2, tipo_servicio=$3, fecha_primera_hoja=$4, aviso_fecha=$5, aviso_correo=$6, correos=$7, contador_dias=$8
       WHERE id=$9
       RETURNING ${SELECT_SERVICIO}`,
      [numero_pedido, proveedor, tipo_servicio, fecha_primera_hoja, avisoFecha, actual.aviso_correo, correos || null, contadorDias, id]
    );
    res.json(conContadorActual(rows[0]));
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
      `SELECT TO_CHAR(fecha_primera_hoja, 'DD/MM/YYYY') AS fecha_primera_hoja, aviso_correo FROM servicios WHERE id=$1`, [id]
    );
    if (!actuales.length) return res.status(404).json({ error: 'Servicio no encontrado' });
    const avisoFecha = calcularFechaAviso(actuales[0].fecha_primera_hoja, cantidad, unidad);
    if (!avisoFecha) {
      return res.status(400).json({ error: 'El servicio no tiene una fecha de primera hoja válida' });
    }
    const contadorDias = calcularContadorDias(avisoFecha);
    const { rows } = await pool.query(
      `UPDATE servicios SET aviso_fecha=$1, aviso_cantidad=$2, aviso_unidad=$3, aviso_correo=$4, contador_dias=$5
       WHERE id=$6
       RETURNING ${SELECT_SERVICIO}`,
      [avisoFecha, cantidad, unidad, actuales[0].aviso_correo, contadorDias, id]
    );
    res.json(conContadorActual(rows[0]));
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

app.get('/api/servicios/:id/aviso/estado', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  try {
    const { rows } = await pool.query(`SELECT ${SELECT_SERVICIO} FROM servicios WHERE id=$1`, [id]);
    if (!rows.length) return res.status(404).json({ error: 'Servicio no encontrado' });
    const servicio = conContadorActual(rows[0]);
    const vencido = servicio.contador_dias !== null && servicio.contador_dias <= 0;
    let envio = { enviado: false };
    if (vencido && !servicio.aviso_enviado_en) {
      try {
        envio = await enviarAvisoServicio(servicio);
      } catch (error) {
        envio = { enviado: false, motivo: 'error_envio', error: error.message };
      }
    }
    res.json({
      estado: vencido ? 'aviso_vencido' : 'activo',
      vencido,
      contador_dias: servicio.contador_dias,
      correo: normalizarCorreos(servicio.correos || servicio.aviso_correo),
      aviso_enviado_en: servicio.aviso_enviado_en,
      envio
    });
  } catch (error) { manejarError(res, error); }
});

// Reservas
app.get('/api/reservas', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, numero_reserva, centro_coste, destino,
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
  if (!fecha) return res.status(400).json({ error: 'Fecha obligatoria o inválida' });
  try {
    const { rows } = await pool.query(
      `INSERT INTO reservas (fecha, numero_reserva, centro_coste, destino, descripcion_material, codigo)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, numero_reserva, centro_coste, destino,
                 descripcion_material, codigo, creado_en`,
      [fecha, numero_reserva, centro_coste, destino, descripcion_material, codigo]
    );
    res.status(201).json(conContadorActual(rows[0]));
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
  if (!fecha) return res.status(400).json({ error: 'Fecha obligatoria o inválida' });
  try {
    const { rows } = await pool.query(
      `UPDATE reservas SET fecha=$1, numero_reserva=$2, centro_coste=$3, destino=$4, descripcion_material=$5, codigo=$6
       WHERE id=$7
       RETURNING id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, numero_reserva, centro_coste, destino,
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
      `SELECT id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, numero_pedido, solicitante, tipo_solicitud,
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
  if (!fecha) return res.status(400).json({ error: 'Fecha obligatoria o inválida' });
  try {
    const { rows } = await pool.query(
      `INSERT INTO pedidos (fecha, numero_pedido, solicitante, tipo_solicitud, descripcion, estado)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, numero_pedido, solicitante, tipo_solicitud,
                 descripcion, estado, creado_en`,
      [fecha, numero_pedido, solicitante, tipo_solicitud, descripcion, estado]
    );
    res.status(201).json(conContadorActual(rows[0]));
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
  if (!fecha) return res.status(400).json({ error: 'Fecha obligatoria o inválida' });
  try {
    const { rows } = await pool.query(
      `UPDATE pedidos SET fecha=$1, numero_pedido=$2, solicitante=$3, tipo_solicitud=$4, descripcion=$5, estado=$6
       WHERE id=$7
       RETURNING id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, numero_pedido, solicitante, tipo_solicitud,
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
    revisarAvisosVencidos();
    setInterval(revisarAvisosVencidos, 15 * 60 * 1000);
  })
  .catch((error) => {
    console.error('No se pudo inicializar la base de datos:', error.message);
    process.exit(1);
  });
