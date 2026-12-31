const express = require('express');
const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');
const nodemailer = require('nodemailer');
const PDFDocument = require('pdfkit');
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

types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));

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

const letrasNumerosYEspacios = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9 ]+$/;
const soloLetrasNumerosServer = /^[A-Za-z0-9]+$/;
const soloLetrasMayusculasServer = /^[A-ZÁÉÍÓÚÜÑ]+$/;

function normalizarFecha(valor) {
  const texto = normalizarTexto(valor);
  if (!texto) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  const m = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}

const SELECT_SERVICIO = `id, numero_solicitud, numero_pedido, proveedor, tipo_servicio,
  TO_CHAR(fecha_primera_hoja, 'DD/MM/YYYY') AS fecha_referencia,
  TO_CHAR(fecha_primera_hoja, 'DD/MM/YYYY') AS fecha_primera_hoja,
  TO_CHAR(aviso_fecha, 'DD/MM/YYYY') AS aviso_fecha,
  aviso_cantidad, aviso_unidad, aviso_correo, correos, contador_dias, aviso_enviado_en, creado_en`;

const SELECT_COMPRA = `id, TO_CHAR(fecha, 'DD/MM/YYYY') AS fecha,
  numero_pedido, tipo, solicitante, datos_compra, proveedor, estado,
  TO_CHAR(aviso_fecha, 'DD/MM/YYYY') AS aviso_fecha,
  aviso_cantidad, aviso_unidad, contador_dias, aviso_enviado_en, aviso_finalizado_en,
  TO_CHAR(aviso_seguimiento_fecha, 'YYYY-MM-DD') AS aviso_seguimiento_fecha, creado_en`;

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

function hoyISOUTC() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString().slice(0, 10);
}

function hoyISOParaguay() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Asuncion',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const get = (t) => partes.find((p) => p.type === t)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function sumarDiasFecha(fecha, cantidadDias) {
  const base = parsearFechaISO(fecha);
  const cant = Number(cantidadDias);
  if (!base || !Number.isInteger(cant) || cant < 1) return null;
  const r = new Date(base.getTime());
  r.setUTCDate(r.getUTCDate() + cant);
  return r.toISOString().slice(0, 10);
}

function avanzarAvisoCompra(fechaAviso, cantidadDias, hoyIso = hoyISOParaguay()) {
  let fecha = normalizarFecha(fechaAviso);
  const cant = Number(cantidadDias);
  if (!fecha || !Number.isInteger(cant) || cant < 1) return { fecha, cambiado: false };
  let cambiado = false;
  let guard = 0;
  while (fecha < hoyIso && guard < 5000) {
    const sig = sumarDiasFecha(fecha, cant);
    if (!sig || sig === fecha) break;
    fecha = sig;
    cambiado = true;
    guard++;
  }
  return { fecha, cambiado };
}

async function conAvisoCompraActual(compra, opciones = {}) {
  if (!compra) return compra;
  if (estaCompraFinalizada(compra)) {
    if (compra.aviso_fecha || compra.contador_dias !== null && compra.contador_dias !== undefined) {
      // asegurar cierre de bucle persistido
      if (compra.id && (compra.aviso_fecha || compra.contador_dias !== null)) {
        await pool.query('UPDATE compras SET aviso_fecha=NULL, contador_dias=NULL WHERE id=$1 AND (aviso_fecha IS NOT NULL OR contador_dias IS NOT NULL)', [compra.id]).catch(() => {});
      }
    }
    return { ...compra, aviso_fecha: compra.aviso_fecha ? null : compra.aviso_fecha, contador_dias: null };
  }
  const cantidad = Number(compra.aviso_cantidad);
  const actualIso = normalizarFecha(compra.aviso_fecha);
  if (!actualIso || !Number.isInteger(cantidad) || cantidad < 1) {
    return { ...compra, contador_dias: calcularContadorDias(compra.aviso_fecha) };
  }
  const hoyIso = opciones.hoyIso || hoyISOParaguay();
  const seguimientoFecha = normalizarFecha(compra.aviso_seguimiento_fecha);
  // Si el aviso está vencido/pendiente de envío para este ciclo, no se adelanta todavía.
  if (actualIso <= hoyIso && seguimientoFecha !== actualIso) {
    return { ...compra, aviso_fecha: formatearFechaDDMMYYYY(actualIso), contador_dias: calcularContadorDias(actualIso) };
  }
  const { fecha, cambiado } = avanzarAvisoCompra(actualIso, cantidad, hoyIso);
  if (cambiado && fecha) {
    const contador = calcularContadorDias(fecha);
    await pool.query('UPDATE compras SET aviso_fecha=$1, contador_dias=$2 WHERE id=$3', [fecha, contador, compra.id]);
    return { ...compra, aviso_fecha: formatearFechaDDMMYYYY(fecha), contador_dias: contador };
  }
  return { ...compra, aviso_fecha: formatearFechaDDMMYYYY(actualIso), contador_dias: calcularContadorDias(actualIso) };
}

function formatearFechaActualParaguay() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Asuncion',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const get = (t) => partes.find((p) => p.type === t)?.value || '';
  return `${get('day')}/${get('month')}/${get('year')}`;
}

function sumarMesesFecha(fecha, cantidadMeses) {
  if (!fecha) return null;
  const base = parsearFechaISO(fecha);
  if (!base) return null;
  const anio = base.getUTCFullYear();
  const mes = base.getUTCMonth() + 1;
  const dia = base.getUTCDate();
  const totalMeses = (mes - 1) + cantidadMeses;
  const anioFinal = anio + Math.floor(totalMeses / 12);
  const mesFinal = ((totalMeses % 12) + 12) % 12;
  const ultimoDia = new Date(Date.UTC(anioFinal, mesFinal + 1, 0)).getUTCDate();
  const resultado = new Date(Date.UTC(anioFinal, mesFinal, Math.min(dia, ultimoDia)));
  return resultado.toISOString().slice(0, 10);
}

function formatearFechaDDMMYYYY(fecha) {
  const iso = normalizarFecha(fecha);
  if (!iso) return String(fecha || '');
  const [anio, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${anio}`;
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
    return sumarMesesFecha(fecha, cantidad);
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
      numero_solicitud TEXT,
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
      solicitante TEXT,
      numero_reserva TEXT NOT NULL,
      centro_coste TEXT NOT NULL,
      destino TEXT NOT NULL,
      descripcion_material TEXT,
      codigo TEXT,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS reserva_materiales (
      id BIGSERIAL PRIMARY KEY,
      reserva_id BIGINT NOT NULL REFERENCES reservas(id) ON DELETE CASCADE,
      cantidad NUMERIC(12,3) NOT NULL,
      unidad TEXT NOT NULL,
      descripcion TEXT NOT NULL,
      codigo TEXT NOT NULL,
      orden INTEGER NOT NULL DEFAULT 0,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_reserva_materiales_reserva
      ON reserva_materiales (reserva_id, orden, id);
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
    CREATE TABLE IF NOT EXISTS compras (
      id BIGSERIAL PRIMARY KEY,
      fecha DATE,
      solicitante TEXT NOT NULL DEFAULT '',
      datos_compra TEXT NOT NULL,
      proveedor TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT '',
      aviso_fecha DATE,
      aviso_cantidad INTEGER,
      aviso_unidad TEXT,
      aviso_correo TEXT,
      correos TEXT,
      contador_dias INTEGER,
      aviso_enviado_en TIMESTAMPTZ,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE servicios ADD COLUMN IF NOT EXISTS numero_solicitud TEXT;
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

    ALTER TABLE reservas ALTER COLUMN descripcion_material DROP NOT NULL;
    ALTER TABLE reservas ALTER COLUMN codigo DROP NOT NULL;
    ALTER TABLE reservas ADD COLUMN IF NOT EXISTS correo_liberacion TEXT;
    ALTER TABLE reservas ADD COLUMN IF NOT EXISTS solicitante TEXT;
    ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS seguimiento_proximo_envio DATE;
    ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS compra_generada_id BIGINT;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS aviso_fecha DATE;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS aviso_cantidad INTEGER;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS aviso_unidad TEXT;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS aviso_correo TEXT;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS correos TEXT;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS contador_dias INTEGER;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS aviso_enviado_en TIMESTAMPTZ;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS solicitante TEXT;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS estado TEXT;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS numero_pedido TEXT;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS tipo TEXT;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS seguimiento_enviado_en TIMESTAMPTZ;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS aviso_nueva_enviado_en TIMESTAMPTZ DEFAULT NOW();
    ALTER TABLE compras ALTER COLUMN aviso_nueva_enviado_en DROP DEFAULT;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS aviso_finalizado_en TIMESTAMPTZ;
    ALTER TABLE compras ADD COLUMN IF NOT EXISTS aviso_seguimiento_fecha DATE;
    CREATE TABLE IF NOT EXISTS compras_solicitantes (
      id BIGSERIAL PRIMARY KEY,
      nombre TEXT NOT NULL,
      correo TEXT NOT NULL,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS compras_solicitantes_nombre_unico ON compras_solicitantes ((LOWER(TRIM(nombre))));
    CREATE TABLE IF NOT EXISTS avisos_cumpleanos_enviados (
      id BIGSERIAL PRIMARY KEY,
      persona TEXT NOT NULL,
      anio INTEGER NOT NULL,
      enviado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (persona, anio)
    );
    CREATE TABLE IF NOT EXISTS feliz_cumpleanos_enviados (
      id BIGSERIAL PRIMARY KEY,
      persona TEXT NOT NULL,
      anio INTEGER NOT NULL,
      enviado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (persona, anio)
    );
    UPDATE compras SET contador_dias = (aviso_fecha - CURRENT_DATE) WHERE aviso_fecha IS NOT NULL;
    UPDATE compras SET seguimiento_enviado_en = NOW() WHERE aviso_enviado_en IS NOT NULL AND seguimiento_enviado_en IS NULL;
    UPDATE compras
    SET estado = 'Finalizada: ' || TO_CHAR(aviso_finalizado_en AT TIME ZONE 'America/Asuncion', 'DD/MM/YYYY')
    WHERE aviso_finalizado_en IS NOT NULL
      AND (estado IS NULL OR BTRIM(estado) = '' OR estado ILIKE 'Finalizada%' AND estado NOT ILIKE 'Finalizada:%');
    UPDATE compras SET estado = 'Finalizada' WHERE estado ILIKE 'Finalizada la compra%';
    UPDATE compras
    SET aviso_fecha = NULL, contador_dias = NULL
    WHERE (aviso_finalizado_en IS NOT NULL OR COALESCE(estado,'') ILIKE 'Finalizada%')
      AND (aviso_fecha IS NOT NULL OR contador_dias IS NOT NULL);
    INSERT INTO reserva_materiales (reserva_id, cantidad, unidad, descripcion, codigo, orden)
    SELECT r.id, 1, 'u',
           COALESCE(NULLIF(TRIM(r.descripcion_material), ''), 'Sin descripción'),
           COALESCE(NULLIF(TRIM(r.codigo), ''), 'S/C'),
           0
    FROM reservas r
    WHERE (
      (r.descripcion_material IS NOT NULL AND TRIM(r.descripcion_material) <> '')
      OR (r.codigo IS NOT NULL AND TRIM(r.codigo) <> '')
    )
    AND NOT EXISTS (
      SELECT 1 FROM reserva_materiales m WHERE m.reserva_id = r.id
    );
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

function esCorreoValido(valor) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(valor || '').trim());
}

function normalizarListaCorreos(valor) {
  const texto = String(valor || '').trim();
  if (!texto) return '';
  const partes = texto.split(/[,;\s]+/).map((c) => c.trim()).filter(Boolean);
  if (!partes.length) return '';
  const unicos = [];
  for (const correo of partes) {
    if (!esCorreoValido(correo)) return null;
    if (!unicos.some((u) => u.toLowerCase() === correo.toLowerCase())) unicos.push(correo);
  }
  return unicos.join(', ');
}

function normalizarCorreoUnico(valor) {
  const lista = normalizarListaCorreos(valor);
  if (lista === null) return null;
  if (!lista) return '';
  if (lista.includes(',')) return null;
  return lista;
}

function fechaHoyAsuncion() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Asuncion',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function obtenerConfigCorreo() {
  const brevoApiKey = process.env.BREVO_API_KEY;
  const smtpHost = process.env.SMTP_HOST;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const resendApiKey = process.env.RESEND_API_KEY;
  const sendgridApiKey = process.env.SENDGRID_API_KEY;
  const from = process.env.SMTP_FROM || process.env.MAIL_FROM || process.env.BREVO_FROM_EMAIL || process.env.RESEND_FROM || process.env.SENDGRID_FROM || smtpUser;
  if (brevoApiKey) return { proveedor: 'brevo', from: from || process.env.BREVO_FROM_EMAIL };
  if (smtpHost && smtpUser && smtpPass) return { proveedor: 'smtp', from: from || smtpUser };
  if (resendApiKey) return { proveedor: 'resend', from: from || process.env.RESEND_FROM };
  if (sendgridApiKey) return { proveedor: 'sendgrid', from: from || process.env.SENDGRID_FROM };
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

function generarPdfAvisoRenovacion(servicio) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).text('Aviso: Renovación de Servicio', { align: 'left' });
    doc.moveDown(1.5);
    doc.fontSize(12);
    const filas = [
      ['N° Solicitud', servicio.numero_solicitud || ''],
      ['N° Pedido', servicio.numero_pedido || ''],
      ['Proveedor', servicio.proveedor || ''],
      ['Tipo Servicio', servicio.tipo_servicio || ''],
      ['Fecha Referencia', servicio.fecha_referencia || servicio.fecha_primera_hoja || '']
    ];
    for (const [etiqueta, valor] of filas) {
      doc.font('Helvetica-Bold').text(`${etiqueta}: `, { continued: true });
      doc.font('Helvetica').text(String(valor));
      doc.moveDown(0.5);
    }
    doc.end();
  });
}

function nombrePdfAviso(servicio) {
  const base = String(servicio.numero_pedido || servicio.id || 'servicio').replace(/[^a-zA-Z0-9_-]+/g, '_');
  return `Aviso-Renovacion-Servicio-${base}.pdf`;
}

async function enviarPorBrevo({ from, to, subject, text, html, attachment }) {
  const apiKey = process.env.BREVO_API_KEY;
  const fromEmail = process.env.BREVO_FROM_EMAIL || from;
  const fromName = process.env.BREVO_FROM_NAME;
  const sender = fromName ? { email: fromEmail, name: fromName } : { email: fromEmail };
  const body = {
    sender,
    to: to.split(',').map((email) => ({ email: email.trim() })).filter((d) => d.email),
    subject
  };
  if (html) body.htmlContent = html;
  else body.textContent = text;
  if (attachment) body.attachment = [{ content: attachment.content.toString('base64'), name: attachment.filename }];
  const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      accept: 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!resp.ok) {
    let detalle = '';
    try { detalle = await resp.text(); } catch {}
    throw new Error(`Brevo ${resp.status}${detalle ? ': ' + detalle : ''}`);
  }
}

async function enviarPorResend({ from, to, subject, text, html, attachment }) {
  const apiKey = process.env.RESEND_API_KEY;
  const body = {
    from,
    to: to.split(',').map((c) => c.trim()).filter(Boolean),
    subject,
    text
  };
  if (html) body.html = html;
  if (attachment) {
    const adj = { filename: attachment.filename, content: attachment.content.toString('base64') };
    if (attachment.cid) {
      adj.content_type = tipoContenidoAdjunto(attachment.filename);
      adj.content_id = attachment.cid;
    }
    body.attachments = [adj];
  }
  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!resp.ok) {
    let detalle = '';
    try { detalle = JSON.stringify(await resp.json()); } catch {}
    throw new Error(`Resend ${resp.status}${detalle ? ': ' + detalle : ''}`);
  }
}

function tipoContenidoAdjunto(nombre = '') {
  const ext = String(nombre).toLowerCase().split('.').pop();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  return 'application/pdf';
}

async function enviarPorSendGrid({ from, to, subject, text, html, attachment }) {
  const apiKey = process.env.SENDGRID_API_KEY;
  const personalizations = [{ to: to.split(',').map((email) => ({ email: email.trim() })).filter((d) => d.email) }];
  const body = {
    personalizations,
    from: { email: from },
    subject,
    content: [{ type: 'text/plain', value: text }]
  };
  if (html) body.content.push({ type: 'text/html', value: html });
  if (attachment) body.attachments = [{
    content: attachment.content.toString('base64'),
    filename: attachment.filename,
    type: tipoContenidoAdjunto(attachment.filename),
    disposition: attachment.cid ? 'inline' : 'attachment',
    ...(attachment.cid ? { content_id: attachment.cid } : {})
  }];
  const resp = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!resp.ok) {
    let detalle = '';
    try { detalle = await resp.text(); } catch {}
    throw new Error(`SendGrid ${resp.status}${detalle ? ': ' + detalle : ''}`);
  }
}

async function enviarAvisoServicio(servicio) {
  const destinatarios = normalizarCorreos(servicio.correos);
  if (!destinatarios) return { enviado: false, motivo: 'sin_correos' };
  const asunto = 'Aviso: Renovación de Servicio';
  const fechaRef = servicio.fecha_referencia || servicio.fecha_primera_hoja || '';
  const fechaInicio = formatearFechaDDMMYYYY(sumarMesesFecha(fechaRef, -1) || fechaRef);
  const texto = [
    'Aviso de renovación de servicio.',
    `Número de solicitud: ${servicio.numero_solicitud || ''}`,
    `Número de pedido: ${servicio.numero_pedido || ''}`,
    `Proveedor: ${servicio.proveedor || ''}`,
    `Tipo de servicio: ${servicio.tipo_servicio || ''}`,
    `Inicio: ${fechaInicio}`,
  ].join('\n');

  const resultado = await enviarCorreoGenerico({ to: destinatarios, subject: asunto, text: texto, attachment: null });
  if (!resultado.enviado) {
    if (resultado.motivo === 'correo_no_configurado') {
      console.warn(`Aviso de servicio ${servicio.id} vencido, pero no hay proveedor de correo configurado.`);
    }
    return { ...resultado, destinatarios };
  }

  await pool.query('UPDATE servicios SET aviso_enviado_en = NOW() WHERE id = $1 AND aviso_enviado_en IS NULL', [servicio.id]);
  return { ...resultado, destinatarios };
}

async function revisarAvisosVencidos() {
  try {
    const { rows } = await pool.query(`
      SELECT ${SELECT_SERVICIO}
      FROM servicios
      WHERE aviso_fecha IS NOT NULL
        AND aviso_enviado_en IS NULL
        AND contador_dias <= 0
        AND COALESCE(NULLIF(correos, ''), '') <> ''
      ORDER BY id DESC
    `);
    for (const servicio of rows) {
      try {
        await enviarAvisoServicio(conContadorActual(servicio));
      } catch (error) {
        console.error(`No se pudo enviar aviso del servicio ${servicio.id}:`, error.message);
      }
    }


  } catch (error) {
    console.error('Error revisando avisos vencidos:', error.message);
  }
}

async function revisarAvisosComprasNuevas() {
  try {
    const { rows } = await pool.query(`
      SELECT ${SELECT_COMPRA}
      FROM compras
      WHERE aviso_nueva_enviado_en IS NULL
        AND fecha IS NOT NULL
        AND (fecha::timestamp + INTERVAL '48 hours') <= NOW()
      ORDER BY id DESC
    `);
    if (!rows.length) return;
    const destino = await obtenerCorreoSeguimientoCompras();
    if (!destino) {
      console.warn('Aviso de compra nueva pendiente, pero no hay correo_liberacion definido en Reservas.');
      return;
    }
    for (const compra of rows) {
      try {
        const resultado = await enviarAvisoCompraNueva(compra, destino);
        if (!resultado.enviado && resultado.motivo && resultado.motivo !== 'sin_correo_seguimiento') {
          console.warn(`No se pudo enviar aviso de compra nueva ${compra.id}: ${resultado.motivo}${resultado.error ? ' - ' + resultado.error : ''}`);
        }
      } catch (error) {
        console.error(`No se pudo enviar aviso de compra nueva ${compra.id}:`, error.message);
      }
    }
  } catch (error) {
    console.error('Error revisando avisos de compras nuevas:', error.message);
  }
}

const CUMPLEANOS_TERNICA = [
  { nombre: 'Diego Lutzen', mes: 10, dia: 16, foto: 'persona-diego-lutzen-foto.jpg', correo: 'dlutzen@ose.com.uy' },
  { nombre: 'Luis Conde', mes: 1, dia: 31, foto: 'persona-luis-conde-foto.jpg', correo: 'luis.conde@ose.com.uy' },
  { nombre: 'Fernando Saracho', mes: 9, dia: 17, foto: 'persona-fernando-saracho-foto.jpg', correo: 'fsaracho@servicios.ose.com.uy' },
  { nombre: 'Lester Regalado', mes: 2, dia: 2, foto: 'persona-lester-regalado-foto.jpg', correo: 'lregalado@servicios.ose.com.uy' },
  { nombre: 'Domingo Balbuena', mes: 12, dia: 22, foto: 'persona-domingo-balbuena-foto.jpg' },
  { nombre: 'Leonardo Menendez', mes: 5, dia: 13, foto: 'persona-leonardo-menendez-foto.jpg' },
  { nombre: 'Facundo Fernández', mes: 3, dia: 16, foto: 'persona-facundo-fernandez-foto.jpg' },
  { nombre: 'Roberto Silva', mes: 7, dia: 12, foto: 'persona-roberto-silva-foto.jpg' },
  { nombre: 'Andrea Bermudez', mes: 4, dia: 9, foto: 'persona-andrea-foto.jpg', correo: 'andrea.bermudez@servicios.ose.com.uy' }
];

function fechaISODesdePartes(anio, mes, dia) {
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return null;
  return fecha.toISOString().slice(0, 10);
}

function restarDiasISO(fechaIso, cantidadDias) {
  const base = parsearFechaISO(fechaIso);
  const cant = Number(cantidadDias);
  if (!base || !Number.isFinite(cant)) return null;
  const r = new Date(base.getTime());
  r.setUTCDate(r.getUTCDate() - cant);
  return r.toISOString().slice(0, 10);
}

function formatearCumpleanosTexto(mes, dia) {
  const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  return `${String(dia).padStart(2, '0')} de ${meses[(mes - 1)] || ''}`.trim();
}

function correosAvisoCumpleanos(excluirCorreo = '') {
  const excluido = String(excluirCorreo || '').trim().toLowerCase();
  const lista = CUMPLEANOS_TERNICA
    .map((p) => (p && p.correo ? String(p.correo).trim() : ''))
    .filter((c) => c && c.toLowerCase() !== excluido)
    .join(', ');
  return normalizarListaCorreos(lista);
}

function escaparHtml(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function enviarAvisoCumpleanos(persona, anio, destinatario) {
  if (!destinatario) return { enviado: false, motivo: 'sin_destinatarios' };
  const fotoPath = path.join(__dirname, persona.foto);
  let contenido;
  try {
    contenido = await fs.promises.readFile(fotoPath);
  } catch (error) {
    return { enviado: false, motivo: 'foto_no_encontrada', error: error.message };
  }
  const fechaCumple = formatearCumpleanosTexto(persona.mes, persona.dia);
  const nombre = escaparHtml(persona.nombre);
  // Brevo no expone Content-ID en su API: allí el cid debe coincidir con el nombre del adjunto.
  const proveedor = obtenerConfigCorreo()?.proveedor;
  const cid = proveedor === 'brevo' ? persona.foto : 'foto-cumpleanos';
  const texto = [
    'Aviso de cumpleaños.',
    '',
    `Nombre: ${persona.nombre}`,
    `Cumpleaños: ${fechaCumple}`,
  ].join('\n');
  const html = [
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;color:#1e293b;">',
    '  <p style="margin:0 0 14px;font-size:16px;">Aviso de cumpleaños.</p>',
    '  <table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">',
    '    <tr>',
    '      <td style="vertical-align:middle;padding-right:16px;">',
    `        <img src="cid:${escaparHtml(cid)}" alt="${nombre}" width="140" height="140" style="display:block;width:140px;height:140px;border-radius:20px;object-fit:cover;">`,
    '      </td>',
    '      <td style="vertical-align:middle;font-size:15px;line-height:1.5;">',
    `        <p style="margin:0 0 8px;"><strong>Nombre:</strong> ${nombre}</p>`,
    `        <p style="margin:0;"><strong>Cumpleaños:</strong> ${escaparHtml(fechaCumple)}</p>`,
    '      </td>',
    '    </tr>',
    '  </table>',
    '</div>'
  ].join('\n');
  const resultado = await enviarCorreoGenerico({
    to: destinatario,
    subject: 'Aviso de Cumpleaños',
    text: texto,
    html,
    attachment: { filename: persona.foto, content: contenido, cid }
  });
  if (!resultado.enviado) return resultado;
  await pool.query(
    'INSERT INTO avisos_cumpleanos_enviados (persona, anio) VALUES ($1, $2) ON CONFLICT (persona, anio) DO NOTHING',
    [persona.nombre, anio]
  );
  return resultado;
}

async function revisarAvisosCumpleanos() {
  try {
    const hoyIso = hoyISOParaguay();
    const anio = Number(hoyIso.slice(0, 4));
    if (!Number.isInteger(anio)) return;
    for (const persona of CUMPLEANOS_TERNICA) {
      try {
        if (!persona || !persona.nombre || !Number.isInteger(persona.mes) || !Number.isInteger(persona.dia) || !persona.foto) continue;
        const cumpleIso = fechaISODesdePartes(anio, persona.mes, persona.dia);
        if (!cumpleIso) continue;
        const avisoIso = restarDiasISO(cumpleIso, 2);
        if (!avisoIso) continue;
        // Enviar 2 días antes; si el servicio estuvo dormido, enviar al despertar antes del cumpleaños.
        if (hoyIso < avisoIso || hoyIso >= cumpleIso) continue;

        const ya = await pool.query(
          'SELECT 1 FROM avisos_cumpleanos_enviados WHERE persona=$1 AND anio=$2 LIMIT 1',
          [persona.nombre, anio]
        );
        if (ya.rowCount) continue;

        const destino = correosAvisoCumpleanos(persona.correo);
        if (destino === null) {
          console.warn(`Aviso de cumpleaños de ${persona.nombre}: dirección de correo inválida; se omite.`);
          continue;
        }
        if (!destino) {
          console.warn(`Aviso de cumpleaños pendiente para ${persona.nombre}: no hay correos de La Ternica para enviar.`);
          continue;
        }

        const resultado = await enviarAvisoCumpleanos(persona, anio, destino);
        if (!resultado.enviado) {
          console.warn(`No se pudo enviar aviso de cumpleaños de ${persona.nombre}: ${resultado.motivo || 'error'}${resultado.error ? ' - ' + resultado.error : ''}`);
          continue;
        }
        console.log(`Aviso de cumpleaños enviado para ${persona.nombre} (${cumpleIso}) a ${resultado.destinatarios || destino}`);
      } catch (error) {
        console.error(`Error procesando aviso de cumpleaños de ${persona?.nombre || 'persona'}:`, error.message);
      }
    }
  } catch (error) {
    console.error('Error revisando avisos de cumpleaños:', error.message);
  }
}

const FELIZ_CUMPLE_IMAGEN = 'feliz-cumple.jpg';
function textoFelizCumpleanos(nombre) {
  return `¡Feliz cumpleaños, ${nombre}! Que los años sigan pasando, las ganas de festejar nunca se terminen y que siempre tengas motivos para brindar. ¡Un abrazo enorme de la Térnica!`;
}

async function enviarFelizCumpleanos(persona, anio, destinatario) {
  if (!destinatario) return { enviado: false, motivo: 'sin_destinatarios' };
  let contenido;
  try {
    contenido = await fs.promises.readFile(path.join(__dirname, FELIZ_CUMPLE_IMAGEN));
  } catch (error) {
    return { enviado: false, motivo: 'imagen_no_encontrada', error: error.message };
  }
  // En Brevo el cid debe coincidir con el nombre del archivo para que incruste la imagen en el cuerpo.
  const proveedor = obtenerConfigCorreo()?.proveedor;
  const cid = proveedor === 'brevo' ? FELIZ_CUMPLE_IMAGEN : 'feliz-cumple';
  const texto = textoFelizCumpleanos(persona.nombre);
  const html = [
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;color:#1e293b;text-align:center;">',
    `  <p style="margin:0 0 18px;"><img src="cid:${escaparHtml(cid)}" alt="Feliz Cumpleaños" style="display:block;max-width:100%;width:360px;height:auto;margin:0 auto;border-radius:12px;"></p>`,
    `  <p style="margin:0;font-size:15px;line-height:1.6;">${escaparHtml(texto)}</p>`,
    '</div>'
  ].join('\n');
  const resultado = await enviarCorreoGenerico({
    to: destinatario,
    subject: 'Feliz Cumpleaños',
    text: texto,
    html,
    attachment: { filename: FELIZ_CUMPLE_IMAGEN, content: contenido, cid }
  });
  if (!resultado.enviado) return resultado;
  await pool.query(
    'INSERT INTO feliz_cumpleanos_enviados (persona, anio) VALUES ($1, $2) ON CONFLICT (persona, anio) DO NOTHING',
    [persona.nombre, anio]
  );
  return resultado;
}

async function revisarFelizCumpleanos() {
  try {
    const hoyIso = hoyISOParaguay();
    const anio = Number(hoyIso.slice(0, 4));
    if (!Number.isInteger(anio)) return;
    for (const persona of CUMPLEANOS_TERNICA) {
      try {
        if (!persona || !persona.nombre || !persona.correo || !Number.isInteger(persona.mes) || !Number.isInteger(persona.dia)) continue;
        const cumpleIso = fechaISODesdePartes(anio, persona.mes, persona.dia);
        if (!cumpleIso || cumpleIso !== hoyIso) continue;

        const ya = await pool.query(
          'SELECT 1 FROM feliz_cumpleanos_enviados WHERE persona=$1 AND anio=$2 LIMIT 1',
          [persona.nombre, anio]
        );
        if (ya.rowCount) continue;

        const destino = normalizarListaCorreos(persona.correo);
        if (!destino) {
          console.warn(`Feliz Cumpleaños de ${persona.nombre}: correo inválido; se omite.`);
          continue;
        }

        const resultado = await enviarFelizCumpleanos(persona, anio, destino);
        if (!resultado.enviado) {
          console.warn(`No se pudo enviar Feliz Cumpleaños de ${persona.nombre}: ${resultado.motivo || 'error'}${resultado.error ? ' - ' + resultado.error : ''}`);
          continue;
        }
        console.log(`Feliz Cumpleaños enviado para ${persona.nombre} (${cumpleIso}) a ${resultado.destinatarios || destino}`);
      } catch (error) {
        console.error(`Error procesando Feliz Cumpleaños de ${persona?.nombre || 'persona'}:`, error.message);
      }
    }
  } catch (error) {
    console.error('Error revisando Feliz Cumpleaños:', error.message);
  }
}

async function revisarSeguimientosAvisoCompras() {
  try {
    const hoyIso = hoyISOParaguay();
    const { rows } = await pool.query(`
      SELECT ${SELECT_COMPRA}
      FROM compras
      WHERE aviso_finalizado_en IS NULL
        AND aviso_fecha IS NOT NULL
        AND aviso_cantidad IS NOT NULL
        AND aviso_cantidad >= 1
        AND COALESCE(NULLIF(TRIM(estado), ''), '') NOT ILIKE 'Finalizada%'
        AND aviso_fecha <= $1::date
        AND (aviso_seguimiento_fecha IS NULL OR aviso_seguimiento_fecha <> aviso_fecha)
      ORDER BY id DESC
    `, [hoyIso]);

    for (const compra of rows) {
      try {
        const avisoFecha = normalizarFecha(compra.aviso_fecha);
        const cantidad = Number(compra.aviso_cantidad);
        if (!avisoFecha || !Number.isInteger(cantidad) || cantidad < 1) continue;
        if (estaCompraFinalizada(compra)) continue;

        const correo = await obtenerCorreoSolicitanteCompra(compra.solicitante);
        if (!correo) {
          console.warn(`Seguimiento de compra ${compra.id}: sin correo para solicitante "${compra.solicitante || ''}".`);
          continue;
        }

        const resultado = await enviarSeguimientoAvisoCompra(compra, correo);
        if (!resultado.enviado) {
          console.warn(`No se pudo enviar seguimiento de aviso de compra ${compra.id}: ${resultado.motivo || 'error'}${resultado.error ? ' - ' + resultado.error : ''}`);
          continue;
        }

        // Marcar ciclo enviado y avanzar al siguiente ciclo.
        let siguiente = sumarDiasFecha(avisoFecha, cantidad);
        let guard = 0;
        while (siguiente && siguiente <= hoyIso && guard < 5000) {
          // Para ciclos perdidos múltiples, avanzamos de a uno por ejecución marcando solo el enviado actual;
          // los siguientes se procesarán en próximas revisiones.
          break;
        }
        // Avanzar un ciclo desde el avisado. Si el siguiente también está vencido, quedará pendiente
        // (aviso_seguimiento_fecha != nuevo aviso_fecha) y se enviará en la próxima revisión.
        const nuevoAvisoFecha = siguiente || avisoFecha;
        const contador = calcularContadorDias(nuevoAvisoFecha);
        await pool.query(
          `UPDATE compras
           SET aviso_seguimiento_fecha=$1, aviso_fecha=$2, contador_dias=$3
           WHERE id=$4`,
          [avisoFecha, nuevoAvisoFecha, contador, compra.id]
        );
      } catch (error) {
        console.error(`No se pudo procesar seguimiento de aviso de compra ${compra.id}:`, error.message);
      }
    }
  } catch (error) {
    console.error('Error revisando seguimientos de aviso de compras:', error.message);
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

// TEMPORAL prueba única del correo "Feliz Cumpleaños" solo al correo de Lester.
let pruebaFelizCumpleanosUnica = false;
app.get('/api/prueba-feliz-cumpleanos', async (req, res) => {
  if (pruebaFelizCumpleanosUnica && req.query.reenvio !== '1') return res.json({ ok: false, motivo: 'ya_enviada' });
  pruebaFelizCumpleanosUnica = true;
  try {
    const persona = CUMPLEANOS_TERNICA.find((p) => p.nombre === 'Lester Regalado');
    const destino = req.query.oto === 'ose' ? 'lregalado@ose.com.uy' : 'lregalado@servicios.ose.com.uy';
    const resultado = await enviarFelizCumpleanos(persona, 2026, destino);
    return res.json({ ok: Boolean(resultado.enviado), motivo: resultado.motivo || null, a: destino });
  } catch (error) {
    return res.status(500).json({ ok: false, error: String(error.message || error).slice(0, 300) });
  }
});

// TEMPORAL diagnóstico de entrega en Brevo (sin secretos).
app.get('/api/diag-brevo', async (req, res) => {
  try {
    const apiKey = process.env.BREVO_API_KEY;
    if (!apiKey) return res.json({ ok: false, motivo: 'sin_api_key' });
    const h = { 'api-key': apiKey, accept: 'application/json' };
    const emailDiag = req.query.oto === 'ose' ? 'lregalado%40ose.com.uy' : 'lregalado%40servicios.ose.com.uy';
    const listaResp = await fetch(`https://api.brevo.com/v3/smtp/emails?email=${emailDiag}&limit=5`, { headers: h });
    const lista = await listaResp.json().catch(() => ({}));
    const ultimo = (lista.transactionalEmails || [])[0] || null;
    if (!ultimo) return res.json({ ok: true, ultimo: null, lista });
    const evResp = await fetch(`https://api.brevo.com/v3/smtp/statistics/events?messageId=${encodeURIComponent(ultimo.messageId)}&limit=50`, { headers: h });
    const ev = await evResp.json().catch(() => ({}));
    const contResp = await fetch(`https://api.brevo.com/v3/smtp/emails/${encodeURIComponent(ultimo.uuid)}`, { headers: h });
    const cont = await contResp.json().catch(() => ({}));
    const cuerpo = String(cont.body || '');
    const idx = cuerpo.indexOf('<img');
    const recResp = await fetch('https://api.brevo.com/v3/smtp/statistics/events?days=1&limit=60', { headers: h });
    const rec = await recResp.json().catch(() => ({}));
    return res.json({
      ok: true,
      ultimo,
      eventos: (ev.events || []).map((e) => ({ email: e.email, event: e.event, reason: e.reason, date: e.date })),
      recientes: (rec.events || []).map((e) => ({ email: e.email, event: e.event, reason: e.reason, date: e.date, subject: e.subject, messageId: e.messageId })).slice(0, 30),
      attachmentCount: cont.attachmentCount,
      img: idx >= 0 ? cuerpo.slice(idx, idx + 110) : null,
      texto: cuerpo.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300)
    });
  } catch (error) {
    return res.status(500).json({ ok: false, error: String(error.message || error).slice(0, 300) });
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

function validarServicio(numero_solicitud, numero_pedido, res) {
  if (!/^[A-Za-z0-9]+$/.test(numero_solicitud)) {
    res.status(400).json({ error: 'Número de Solicitud: solo letras y números' });
    return false;
  }
  if (!/^[A-Za-z0-9]+$/.test(numero_pedido)) {
    res.status(400).json({ error: 'Número de Pedido: solo letras y números' });
    return false;
  }
  return true;
}

app.post('/api/servicios', async (req, res) => {
  const numero_solicitud = normalizarTexto(req.body.numero_solicitud);
  const numero_pedido = normalizarTexto(req.body.numero_pedido);
  const proveedor = normalizarTexto(req.body.proveedor);
  const tipo_servicio = normalizarTexto(req.body.tipo_servicio);
  const fecha_referencia = normalizarFecha(req.body.fecha_referencia || req.body.fecha_primera_hoja);
  const correos = normalizarTexto(req.body.correos || '').split(',').map(c => c.trim()).filter(c => c).join(', ');
  if (!numero_solicitud || !numero_pedido || !proveedor || !tipo_servicio) {
    return res.status(400).json({ error: 'N° Solicitud, N° Pedido, Proveedor y Tipo de Servicio son obligatorios' });
  }
  if (!validarServicio(numero_solicitud, numero_pedido, res)) return;
  if (!fecha_referencia) {
    return res.status(400).json({ error: 'Fecha referencia obligatoria o inválida' });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO servicios (numero_solicitud, numero_pedido, proveedor, tipo_servicio, fecha_primera_hoja, correos)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING ${SELECT_SERVICIO}`,
      [numero_solicitud, numero_pedido, proveedor, tipo_servicio, fecha_referencia, correos || null]
    );
    res.status(201).json(conContadorActual(rows[0]));
  } catch (error) { manejarError(res, error); }
});

app.put('/api/servicios/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  const numero_solicitud = normalizarTexto(req.body.numero_solicitud);
  const numero_pedido = normalizarTexto(req.body.numero_pedido);
  const proveedor = normalizarTexto(req.body.proveedor);
  const tipo_servicio = normalizarTexto(req.body.tipo_servicio);
  const fecha_referencia = normalizarFecha(req.body.fecha_referencia || req.body.fecha_primera_hoja);
  const correos = normalizarTexto(req.body.correos || '').split(',').map(c => c.trim()).filter(c => c).join(', ');
  if (!numero_solicitud || !numero_pedido || !proveedor || !tipo_servicio) {
    return res.status(400).json({ error: 'N° Solicitud, N° Pedido, Proveedor y Tipo de Servicio son obligatorios' });
  }
  if (!validarServicio(numero_solicitud, numero_pedido, res)) return;
  if (!fecha_referencia) {
    return res.status(400).json({ error: 'Fecha referencia obligatoria o inválida' });
  }
  try {
    const { rows: actuales } = await pool.query(
      `SELECT TO_CHAR(aviso_fecha,'YYYY-MM-DD') AS aviso_fecha, aviso_cantidad, aviso_unidad, aviso_correo, aviso_enviado_en FROM servicios WHERE id=$1`, [id]
    );
    if (!actuales.length) return res.status(404).json({ error: 'Servicio no encontrado' });
    const actual = actuales[0];
    const avisoFecha = actual.aviso_cantidad && actual.aviso_unidad
      ? calcularFechaAviso(fecha_referencia, actual.aviso_cantidad, actual.aviso_unidad)
      : actual.aviso_fecha;
    const contadorDias = calcularContadorDias(avisoFecha);
    const avisoEnviadoEn = avisoFecha && actual.aviso_fecha && String(avisoFecha) !== String(actual.aviso_fecha).slice(0, 10) ? null : actual.aviso_enviado_en;
    const { rows } = await pool.query(
      `UPDATE servicios SET numero_solicitud=$1, numero_pedido=$2, proveedor=$3, tipo_servicio=$4, fecha_primera_hoja=$5, aviso_fecha=$6, aviso_correo=$7, correos=$8, contador_dias=$9, aviso_enviado_en=$10
       WHERE id=$11
       RETURNING ${SELECT_SERVICIO}`,
      [numero_solicitud, numero_pedido, proveedor, tipo_servicio, fecha_referencia, avisoFecha, actual.aviso_correo, correos || null, contadorDias, avisoEnviadoEn, id]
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
      `SELECT TO_CHAR(fecha_primera_hoja, 'DD/MM/YYYY') AS fecha_primera_hoja, TO_CHAR(aviso_fecha,'YYYY-MM-DD') AS aviso_fecha_actual, aviso_correo, aviso_enviado_en FROM servicios WHERE id=$1`, [id]
    );
    if (!actuales.length) return res.status(404).json({ error: 'Servicio no encontrado' });
    const avisoFecha = calcularFechaAviso(actuales[0].fecha_primera_hoja, cantidad, unidad);
    if (!avisoFecha) {
      return res.status(400).json({ error: 'El servicio no tiene una fecha de referencia válida' });
    }
    const contadorDias = calcularContadorDias(avisoFecha);
    const actual = actuales[0];
    let avisoEnviadoEn = actual.aviso_fecha_actual && String(avisoFecha) !== String(actual.aviso_fecha_actual).slice(0, 10) ? null : actual.aviso_enviado_en;
    if (req.body.reset_envio === true) avisoEnviadoEn = null;
    const { rows } = await pool.query(
      `UPDATE servicios SET aviso_fecha=$1, aviso_cantidad=$2, aviso_unidad=$3, aviso_correo=$4, contador_dias=$5, aviso_enviado_en=$6
       WHERE id=$7
       RETURNING ${SELECT_SERVICIO}`,
      [avisoFecha, cantidad, unidad, actual.aviso_correo, contadorDias, avisoEnviadoEn, id]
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
const CENTROS_COSTE_RESERVA = new Set(['533505', '533501', '533502', '533606']);
const REGEX_DESTINO_RESERVA = /^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9\s]+$/;

function validarReserva(numero_reserva, centro_coste, destino, res) {
  if (!/^\d+$/.test(numero_reserva)) {
    res.status(400).json({ error: 'Número de Reserva: solo se permiten números' });
    return false;
  }
  if (!CENTROS_COSTE_RESERVA.has(centro_coste)) {
    res.status(400).json({ error: 'Centro de Coste inválido' });
    return false;
  }
  if (!REGEX_DESTINO_RESERVA.test(destino)) {
    res.status(400).json({ error: 'Destino: solo letras, números y espacios' });
    return false;
  }
  return true;
}

function parsearMateriales(body) {
  let crudos = body && Array.isArray(body.materiales) ? body.materiales : null;
  if (!crudos) {
    const descripcion = normalizarTexto(body && body.descripcion_material);
    const codigo = normalizarTexto(body && body.codigo);
    crudos = (descripcion || codigo)
      ? [{ cantidad: 1, unidad: 'u', descripcion, codigo }]
      : [];
  }
  if (!crudos.length) return { error: 'Agregue al menos un material' };

  const materiales = [];
  for (let i = 0; i < crudos.length; i += 1) {
    const item = crudos[i] || {};
    const cantidad = Number(String(item.cantidad ?? '').replace(',', '.'));
    const unidad = normalizarTexto(item.unidad);
    const descripcion = normalizarTexto(item.descripcion);
    const codigo = normalizarTexto(item.codigo);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      return { error: `Material ${i + 1}: la cantidad debe ser mayor que cero` };
    }
    if (!unidad) return { error: `Material ${i + 1}: la unidad es obligatoria` };
    if (unidad.length > 30) return { error: `Material ${i + 1}: la unidad no puede superar 30 caracteres` };
    if (!descripcion) return { error: `Material ${i + 1}: la descripción es obligatoria` };
    if (!codigo) return { error: `Material ${i + 1}: el código es obligatorio` };
    materiales.push({ cantidad: Math.round(cantidad * 1000) / 1000, unidad, descripcion, codigo });
  }
  return { materiales };
}

async function guardarMateriales(client, reservaId, materiales) {
  await client.query('DELETE FROM reserva_materiales WHERE reserva_id=$1', [reservaId]);
  if (!materiales.length) return;

  const valores = [];
  const params = [];
  materiales.forEach((material, i) => {
    const base = i * 5;
    params.push(reservaId, material.cantidad, material.unidad, material.descripcion, material.codigo);
    valores.push(`($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},${i})`);
  });
  await client.query(
    `INSERT INTO reserva_materiales (reserva_id, cantidad, unidad, descripcion, codigo, orden)
     VALUES ${valores.join(', ')}`,
    params
  );
}

function reservaConMateriales(reserva, materiales) {
  const lista = materiales || [];
  const primero = lista[0] || null;
  return {
    ...reserva,
    materiales: lista,
    descripcion_material: primero ? primero.descripcion : (reserva.descripcion_material || ''),
    codigo: primero ? primero.codigo : (reserva.codigo || '')
  };
}

function textoMaterialesReserva(materiales) {
  return (materiales || []).map((m, i) => {
    const cantidad = formatearCantidadServidor(m.cantidad);
    return `${i + 1}. Cantidad: ${cantidad}\n   Unidad: ${m.unidad || ''}\n   Descripción: ${m.descripcion || ''}\n   Código: ${m.codigo || ''}`;
  }).join('\n\n');
}

function formatearCantidadServidor(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return String(valor ?? '');
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(3).replace(/\.?0+$/, '').replace('.', ',');
}

async function enviarCorreoGenerico({ to, subject, text, html, attachment }) {
  const destinatarios = normalizarCorreos(to);
  if (!destinatarios) return { enviado: false, motivo: 'sin_correos' };
  const config = obtenerConfigCorreo();
  if (!config) return { enviado: false, motivo: 'correo_no_configurado', destinatarios };
  const from = config.from;
  if (!from) return { enviado: false, motivo: 'falta_remitente', destinatarios };

  if (config.proveedor === 'brevo') {
    await enviarPorBrevo({ from, to: destinatarios, subject, text, html, attachment });
  } else if (config.proveedor === 'smtp') {
    const transportador = crearTransportadorCorreo();
    if (!transportador) return { enviado: false, motivo: 'smtp_no_configurado', destinatarios };
    const mail = { from, to: destinatarios, subject, text };
    if (html) mail.html = html;
    if (attachment) mail.attachments = [{
      filename: attachment.filename,
      content: attachment.content,
      contentType: tipoContenidoAdjunto(attachment.filename),
      ...(attachment.cid ? { cid: attachment.cid, contentDisposition: 'inline' } : {})
    }];
    await transportador.sendMail(mail);
  } else if (config.proveedor === 'resend') {
    await enviarPorResend({ from, to: destinatarios, subject, text, html, attachment });
  } else if (config.proveedor === 'sendgrid') {
    await enviarPorSendGrid({ from, to: destinatarios, subject, text, html, attachment });
  } else {
    return { enviado: false, motivo: 'correo_no_configurado', destinatarios };
  }
  return { enviado: true, destinatarios, proveedor: config.proveedor };
}

async function enviarCorreoLiberacionReserva(reserva, correo) {
  const asunto = 'Liberación de Reserva';
  const texto = [
    'Se registró una reserva con fecha actual.',
    '',
    `Fecha: ${reserva.fecha || ''}`,
    `Solicitante: ${reserva.solicitante || ''}`,
    `Número de reserva: ${reserva.numero_reserva || ''}`,
    `Centro de coste: ${reserva.centro_coste || ''}`,
    `Destino: ${reserva.destino || ''}`,
    '',
    'Materiales:',
    textoMaterialesReserva(reserva.materiales || [])
  ].join('\n');
  return enviarCorreoGenerico({ to: correo, subject: asunto, text: texto, attachment: null });
}

async function dispararCorreoLiberacionReserva(reserva, correo) {
  const destino = normalizarListaCorreos(correo);
  const fechaReserva = String(normalizarFecha(reserva.fecha) || '');
  const hoy = fechaHoyAsuncion();
  console.log(`Reserva ${reserva.id}: evaluar correo liberación (fecha=${fechaReserva}, hoy=${hoy}, correo=${destino ? 'sí' : 'no'})`);
  if (!destino) {
    const motivo = String(correo || '').trim() ? 'correo_invalido' : 'sin_correo';
    console.warn(`Correo de liberación no enviado para reserva ${reserva.id}: ${motivo}`);
    return { enviado: false, motivo };
  }
  if (fechaReserva !== hoy) {
    console.warn(`Correo de liberación no enviado para reserva ${reserva.id}: fecha_no_actual`);
    return { enviado: false, motivo: 'fecha_no_actual' };
  }
  try {
    const resultado = await enviarCorreoLiberacionReserva(reserva, destino);
    if (resultado.enviado) {
      console.log(`Correo de liberación enviado para reserva ${reserva.id} a ${destino}`);
    } else {
      console.warn(`Correo de liberación no enviado para reserva ${reserva.id}: ${resultado.motivo || 'desconocido'}`);
    }
    return resultado;
  } catch (error) {
    console.error(`No se pudo enviar correo de liberación de reserva ${reserva.id}:`, error.message);
    return { enviado: false, motivo: 'error_envio' };
  }
}

async function cargarMaterialesReservas(ids) {
  const mapa = new Map();
  if (!ids.length) return mapa;
  const { rows } = await pool.query(
    `SELECT reserva_id, cantidad, unidad, descripcion, codigo
     FROM reserva_materiales
     WHERE reserva_id = ANY($1::bigint[])
     ORDER BY reserva_id, orden, id`,
    [ids]
  );
  rows.forEach((m) => {
    const id = String(m.reserva_id);
    if (!mapa.has(id)) mapa.set(id, []);
    mapa.get(id).push({
      cantidad: Number(m.cantidad),
      unidad: m.unidad,
      descripcion: m.descripcion,
      codigo: m.codigo
    });
  });
  return mapa;
}

app.get('/api/reservas', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, solicitante, numero_reserva, centro_coste, destino,
              correo_liberacion, descripcion_material, codigo, creado_en
       FROM reservas ORDER BY id DESC`
    );
    const mapa = await cargarMaterialesReservas(rows.map((r) => r.id));
    res.json(rows.map((r) => reservaConMateriales(r, mapa.get(String(r.id)) || [])));
  } catch (error) { manejarError(res, error); }
});

app.post('/api/reservas', async (req, res) => {
  const fecha = normalizarFecha(req.body.fecha);
  const solicitante = normalizarTexto(req.body.solicitante);
  const numero_reserva = normalizarTexto(req.body.numero_reserva);
  const centro_coste = normalizarTexto(req.body.centro_coste);
  const destino = normalizarTexto(req.body.destino);
  const correoRaw = normalizarTexto(req.body.correo_liberacion);
  const correo_liberacion = normalizarListaCorreos(correoRaw);
  if (!solicitante || !numero_reserva || !centro_coste || !destino) {
    return res.status(400).json({ error: 'Solicitante, Número de Reserva, Centro de Coste y Destino son obligatorios' });
  }
  if (!validarReserva(numero_reserva, centro_coste, destino, res)) return;
  if (!fecha) return res.status(400).json({ error: 'Fecha obligatoria o inválida' });
  if (correoRaw && !correo_liberacion) {
    return res.status(400).json({ error: 'Correo: ingrese uno o más correos válidos (separados por coma)' });
  }
  const parseo = parsearMateriales(req.body);
  if (parseo.error) return res.status(400).json({ error: parseo.error });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO reservas (fecha, solicitante, numero_reserva, centro_coste, destino, correo_liberacion)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, solicitante, numero_reserva, centro_coste, destino,
                 correo_liberacion, descripcion_material, codigo, creado_en`,
      [fecha, solicitante, numero_reserva, centro_coste, destino, correo_liberacion || null]
    );
    const reserva = rows[0];
    await guardarMateriales(client, reserva.id, parseo.materiales);
    await client.query('COMMIT');
    const respuesta = reservaConMateriales(reserva, parseo.materiales);
    await dispararCorreoLiberacionReserva(respuesta, correo_liberacion);
    res.status(201).json(respuesta);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    manejarError(res, error);
  } finally {
    client.release();
  }
});

app.put('/api/reservas/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  const fecha = normalizarFecha(req.body.fecha);
  const solicitante = normalizarTexto(req.body.solicitante);
  const numero_reserva = normalizarTexto(req.body.numero_reserva);
  const centro_coste = normalizarTexto(req.body.centro_coste);
  const destino = normalizarTexto(req.body.destino);
  const correoRaw = normalizarTexto(req.body.correo_liberacion);
  const correo_liberacion = normalizarListaCorreos(correoRaw);
  if (!solicitante || !numero_reserva || !centro_coste || !destino) {
    return res.status(400).json({ error: 'Solicitante, Número de Reserva, Centro de Coste y Destino son obligatorios' });
  }
  if (!validarReserva(numero_reserva, centro_coste, destino, res)) return;
  if (!fecha) return res.status(400).json({ error: 'Fecha obligatoria o inválida' });
  if (correoRaw && !correo_liberacion) {
    return res.status(400).json({ error: 'Correo: ingrese uno o más correos válidos (separados por coma)' });
  }
  const parseo = parsearMateriales(req.body);
  if (parseo.error) return res.status(400).json({ error: parseo.error });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `UPDATE reservas SET fecha=$1, solicitante=$2, numero_reserva=$3, centro_coste=$4, destino=$5, correo_liberacion=$6
       WHERE id=$7
       RETURNING id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, solicitante, numero_reserva, centro_coste, destino,
                 correo_liberacion, descripcion_material, codigo, creado_en`,
      [fecha, solicitante, numero_reserva, centro_coste, destino, correo_liberacion || null, id]
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Reserva no encontrada' });
    }
    await guardarMateriales(client, id, parseo.materiales);
    await client.query('COMMIT');
    const respuesta = reservaConMateriales(rows[0], parseo.materiales);
    await dispararCorreoLiberacionReserva(respuesta, correo_liberacion);
    res.json(respuesta);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    manejarError(res, error);
  } finally {
    client.release();
  }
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
const TIPOS_SOLICITUD_PEDIDO = new Set(['CP', 'CD']);

function validarPedido(numero_pedido, tipo_solicitud, res) {
  if (!/^[A-Za-z0-9]+$/.test(numero_pedido)) {
    res.status(400).json({ error: 'Número de Solicitud: solo letras y números' });
    return false;
  }
  if (!TIPOS_SOLICITUD_PEDIDO.has(tipo_solicitud)) {
    res.status(400).json({ error: 'Tipo de Solicitud inválido (CP o CD)' });
    return false;
  }
  return true;
}

function fechaProximoEnvioPedido(estado, estadoAnterior, proximoActual) {
  if (estado !== 'Enviada') return null;
  if (estadoAnterior === 'Enviada' && proximoActual) return proximoActual;
  return sumarDiasFecha(fechaHoyAsuncion(), 3);
}

function esEstadoFinalizadaPedido(estado) {
  return /^finalizada\b/i.test(normalizarTexto(estado));
}

async function crearCompraDesdePedidoFinalizado(client, pedido) {
  const { rows } = await client.query(
    `INSERT INTO compras (fecha, numero_pedido, tipo, solicitante, datos_compra, proveedor, estado)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING id`,
    [
      fechaHoyAsuncion(),
      'Pendiente',
      pedido.tipo_solicitud,
      pedido.solicitante,
      pedido.descripcion,
      'Pendiente',
      'Pendiente'
    ]
  );
  return rows[0];
}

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
    return res.status(400).json({ error: 'Número de Solicitud, Solicitante, Tipo de Solicitud, Descripción y Estado son obligatorios' });
  }
  if (!validarPedido(numero_pedido, tipo_solicitud, res)) return;
  if (!fecha) return res.status(400).json({ error: 'Fecha obligatoria o inválida' });
  try {
    const proximoEnvio = fechaProximoEnvioPedido(estado, '', null);
    const { rows } = await pool.query(
      `INSERT INTO pedidos (fecha, numero_pedido, solicitante, tipo_solicitud, descripcion, estado, seguimiento_proximo_envio)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, numero_pedido, solicitante, tipo_solicitud,
                 descripcion, estado, creado_en`,
      [fecha, numero_pedido, solicitante, tipo_solicitud, descripcion, estado, proximoEnvio]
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
    return res.status(400).json({ error: 'Número de Solicitud, Solicitante, Tipo de Solicitud, Descripción y Estado son obligatorios' });
  }
  if (!validarPedido(numero_pedido, tipo_solicitud, res)) return;
  if (!fecha) return res.status(400).json({ error: 'Fecha obligatoria o inválida' });
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const actualRes = await client.query(
        'SELECT estado, seguimiento_proximo_envio, compra_generada_id FROM pedidos WHERE id=$1 FOR UPDATE',
        [id]
      );
      if (!actualRes.rows.length) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Pedido no encontrado' });
      }
      const actual = actualRes.rows[0];
      const proximoEnvio = fechaProximoEnvioPedido(estado, actual.estado, actual.seguimiento_proximo_envio);
      const { rows } = await client.query(
        `UPDATE pedidos
         SET fecha=$1, numero_pedido=$2, solicitante=$3, tipo_solicitud=$4, descripcion=$5, estado=$6,
             seguimiento_proximo_envio=$7
         WHERE id=$8
         RETURNING id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, numero_pedido, solicitante, tipo_solicitud,
                   descripcion, estado, creado_en, compra_generada_id`,
        [fecha, numero_pedido, solicitante, tipo_solicitud, descripcion, estado, proximoEnvio, id]
      );
      const pedido = rows[0];
      if (esEstadoFinalizadaPedido(estado) &&
          !esEstadoFinalizadaPedido(actual.estado) &&
          !pedido.compra_generada_id) {
        const compra = await crearCompraDesdePedidoFinalizado(client, pedido);
        await client.query('UPDATE pedidos SET compra_generada_id=$1 WHERE id=$2', [compra.id, id]);
        pedido.compra_generada_id = compra.id;
      }
      await client.query('COMMIT');
      res.json(pedido);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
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

function normalizarIds(ids) {
  if (!Array.isArray(ids)) return [];
  return ids.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
}

function enviarPdfListado(res, { titulo, subtitulo, columnas, filas, nombre }) {
  const doc = new PDFDocument({ size: 'A4', margin: 36, layout: 'landscape' });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  doc.on('end', () => {
    const pdf = Buffer.concat(chunks);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${nombre}"`);
    res.send(pdf);
  });

  const pageW = () => doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const x0 = () => doc.page.margins.left;
  const bottom = () => doc.page.height - doc.page.margins.bottom;

  const dibujarEncabezado = () => {
    doc.font('Helvetica-Bold').fontSize(16).fillColor('#1f4b99').text(titulo, x0(), doc.y, { width: pageW() });
    doc.moveDown(0.2);
    doc.font('Helvetica').fontSize(9).fillColor('#555').text(subtitulo, x0(), doc.y, { width: pageW() });
    doc.moveDown(0.8);
  };

  const widths = columnas.map((c) => Math.floor(pageW() * c.w));
  const ajuste = pageW() - widths.reduce((a, b) => a + b, 0);
  widths[widths.length - 1] += ajuste;

  const dibujarCabeceraTabla = () => {
    const y = doc.y;
    let x = x0();
    const h = 18;
    doc.save();
    doc.fillColor('#eef3fb').rect(x0(), y, pageW(), h).fill();
    doc.restore();
    columnas.forEach((col, i) => {
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#1f4b99').text(col.label, x + 3, y + 5, { width: widths[i] - 6, height: h - 6, ellipsis: true });
      x += widths[i];
    });
    doc.y = y + h;
    doc.moveTo(x0(), doc.y).lineTo(x0() + pageW(), doc.y).strokeColor('#cfd8e6').lineWidth(0.5).stroke();
  };

  const altoMateriales = (materiales, w) => {
    const lista = Array.isArray(materiales) ? materiales : [];
    if (!lista.length) return 18;
    let h = 8;
    lista.forEach((m, idx) => {
      const desc = `${idx + 1}. ${m.descripcion || ''}`;
      const detalle = `Cantidad: ${formatearCantidadServidor(m.cantidad)}  Unidad: ${m.unidad || ''}  Código: ${m.codigo || ''}`;
      doc.font('Helvetica-Bold').fontSize(7.5);
      h += doc.heightOfString(desc, { width: w - 10 }) + 2;
      doc.font('Helvetica').fontSize(7);
      h += doc.heightOfString(detalle, { width: w - 10 }) + 6;
    });
    return Math.max(18, h);
  };

  const dibujarMateriales = (materiales, x, y, w, h) => {
    const lista = Array.isArray(materiales) ? materiales : [];
    if (!lista.length) {
      doc.font('Helvetica').fontSize(8).fillColor('#182230').text('—', x + 3, y + 4, { width: w - 6, height: h - 6 });
      return;
    }
    let yy = y + 4;
    const limite = y + h - 4;
    lista.forEach((m, idx) => {
      if (yy > limite - 10) return;
      const desc = `${idx + 1}. ${m.descripcion || ''}`;
      const detalle = `Cantidad: ${formatearCantidadServidor(m.cantidad)}  Unidad: ${m.unidad || ''}  Código: ${m.codigo || ''}`;
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#182230').text(desc, x + 3, yy, { width: w - 10 });
      yy = doc.y + 1;
      doc.font('Helvetica').fontSize(7).fillColor('#444').text(detalle, x + 3, yy, { width: w - 10 });
      yy = doc.y + 4;
      if (idx < lista.length - 1 && yy < limite - 2) {
        doc.moveTo(x + 3, yy - 2).lineTo(x + w - 3, yy - 2).strokeColor('#e6ebf2').lineWidth(0.3).stroke();
      }
    });
  };

  const altoFila = (fila) => {
    let h = 18;
    columnas.forEach((col, i) => {
      if (col.tipo === 'materiales') {
        h = Math.max(h, altoMateriales(fila[col.key], widths[i]));
      } else {
        const texto = String(fila[col.key] ?? '');
        const alto = doc.heightOfString(texto, { width: widths[i] - 6, font: 'Helvetica', size: 8 });
        h = Math.max(h, alto + 8);
      }
    });
    return Math.min(h, 220);
  };

  dibujarEncabezado();
  dibujarCabeceraTabla();

  if (!filas.length) {
    doc.moveDown(1);
    doc.font('Helvetica').fontSize(10).fillColor('#666').text('Sin registros para exportar.', x0(), doc.y, { width: pageW() });
  }

  filas.forEach((fila, idx) => {
    const h = altoFila(fila);
    if (doc.y + h > bottom()) {
      doc.addPage();
      dibujarEncabezado();
      dibujarCabeceraTabla();
    }
    const y = doc.y;
    if (idx % 2 === 0) {
      doc.save();
      doc.fillColor('#fafbfd').rect(x0(), y, pageW(), h).fill();
      doc.restore();
    }
    let x = x0();
    columnas.forEach((col, i) => {
      if (col.tipo === 'materiales') {
        dibujarMateriales(fila[col.key], x, y, widths[i], h);
      } else {
        const texto = String(fila[col.key] ?? '');
        doc.font('Helvetica').fontSize(8).fillColor('#182230').text(texto, x + 3, y + 4, { width: widths[i] - 6, height: h - 6, ellipsis: true });
      }
      x += widths[i];
    });
    doc.y = y + h;
    doc.moveTo(x0(), doc.y).lineTo(x0() + pageW(), doc.y).strokeColor('#e6ebf2').lineWidth(0.3).stroke();
  });

  const total = `Total: ${filas.length}`;
  if (doc.y + 20 > bottom()) doc.addPage();
  doc.moveDown(0.6);
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#333').text(total, x0(), doc.y, { width: pageW(), align: 'right' });
  doc.end();
}


// Compras aviso (modal) - solo días, con recurrencia automática
app.put('/api/compras/:id/aviso', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  const cantidad = Number(req.body.cantidad);
  const unidad = normalizarTexto(req.body.unidad) || 'dias';
  if (!Number.isInteger(cantidad) || cantidad < 1) {
    return res.status(400).json({ error: 'La cantidad debe ser un número entero mayor que cero' });
  }
  if (unidad !== 'dias') {
    return res.status(400).json({ error: 'La unidad de aviso para compras debe ser días' });
  }
  try {
    const { rows: actuales } = await pool.query(
      `SELECT ${SELECT_COMPRA} FROM compras WHERE id=$1`, [id]
    );
    if (!actuales.length) return res.status(404).json({ error: 'Compra no encontrada' });
    const actual = actuales[0];
    if (actual.aviso_finalizado_en) {
      return res.status(400).json({ error: 'El aviso de esta compra está finalizado' });
    }
    const avisoFechaBase = calcularFechaAviso(actual.fecha, cantidad, 'dias');
    if (!avisoFechaBase) {
      return res.status(400).json({ error: 'La compra no tiene una fecha válida' });
    }
    const { fecha: avisoFecha } = avanzarAvisoCompra(avisoFechaBase, cantidad);
    const contadorDias = calcularContadorDias(avisoFecha);
    const { rows } = await pool.query(
      `UPDATE compras SET aviso_fecha=$1, aviso_cantidad=$2, aviso_unidad='dias', contador_dias=$3, aviso_enviado_en=NULL, aviso_seguimiento_fecha=NULL
       WHERE id=$4
       RETURNING ${SELECT_COMPRA}`,
      [avisoFecha, cantidad, contadorDias, id]
    );
    res.json(await conAvisoCompraActual(rows[0]));
  } catch (error) { manejarError(res, error); }
});

app.put('/api/compras/:id/finalizar-aviso', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  try {
    const actualRes = await pool.query('SELECT estado FROM compras WHERE id=$1', [id]);
    if (!actualRes.rows.length) return res.status(404).json({ error: 'Compra no encontrada' });
    const estadoAnterior = normalizarTexto(actualRes.rows[0].estado);

    const estado = `Finalizada: ${formatearFechaActualParaguay()}`;
    const { rows } = await pool.query(
      `UPDATE compras
       SET estado=$1, aviso_finalizado_en=NOW(), aviso_fecha=NULL, contador_dias=NULL
       WHERE id=$2
       RETURNING ${SELECT_COMPRA}`,
      [estado, id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Compra no encontrada' });

    const compra = await conAvisoCompraActual(rows[0]);
    if (estadoAnterior !== estado) {
      try {
        const r = await enviarAvisoActualizacionCompra(compra);
        if (!r.enviado) {
          console.warn(`No se pudo enviar aviso de actualización de compra ${id}: ${r.motivo || 'error'}${r.error ? ' - ' + r.error : ''}`);
        }
      } catch (e) {
        console.error(`No se pudo enviar aviso de actualización de compra ${id}:`, e.message);
      }
    }

    res.json(compra);
  } catch (error) { manejarError(res, error); }
});

// Compras
app.get('/api/compras/solicitantes', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, correo, creado_en
       FROM compras_solicitantes
       ORDER BY LOWER(nombre) ASC, id ASC`
    );
    res.json(rows);
  } catch (error) { manejarError(res, error); }
});

app.post('/api/compras/solicitantes', async (req, res) => {
  const nombre = normalizarTexto(req.body.nombre);
  const correo = normalizarListaCorreos(req.body.correo);
  if (!nombre) return res.status(400).json({ error: 'El nombre del solicitante es obligatorio' });
  if (!correo || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) {
    return res.status(400).json({ error: 'Ingrese un correo válido' });
  }
  try {
    const { rows } = await pool.query(
      `INSERT INTO compras_solicitantes (nombre, correo)
       VALUES ($1, $2)
       ON CONFLICT ((LOWER(TRIM(nombre))))
       DO UPDATE SET correo = EXCLUDED.correo, nombre = EXCLUDED.nombre
       RETURNING id, nombre, correo, creado_en`,
      [nombre, correo]
    );
    res.status(201).json(rows[0]);
  } catch (error) { manejarError(res, error); }
});

app.delete('/api/compras/solicitantes/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  try {
    const { rowCount } = await pool.query('DELETE FROM compras_solicitantes WHERE id=$1', [id]);
    if (!rowCount) return res.status(404).json({ error: 'Solicitante no encontrado' });
    res.status(204).end();
  } catch (error) { manejarError(res, error); }
});

app.get('/api/compras', async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT ${SELECT_COMPRA} FROM compras ORDER BY id DESC`
    );
    const salida = [];
    for (const row of rows) salida.push(await conAvisoCompraActual(row));
    res.json(salida);
  } catch (error) { manejarError(res, error); }
});

app.post('/api/compras', async (req, res) => {
  const fecha = normalizarFecha(req.body.fecha);
  const numero_pedido = normalizarTexto(req.body.numero_pedido).replace(/[^A-Za-z0-9]/g, '');
  const tipo = normalizarTexto(req.body.tipo).toUpperCase().replace(/[^A-ZÁÉÍÓÚÜÑ]/g, '');
  const solicitante = normalizarTexto(req.body.solicitante);
  const datos_compra = normalizarTexto(req.body.datos_compra);
  const proveedor = normalizarTexto(req.body.proveedor);
  const estado = normalizarTexto(req.body.estado);
  if (!numero_pedido || !tipo || !solicitante || !datos_compra || !proveedor || !estado) {
    return res.status(400).json({ error: 'N° Pedido, Tipo, Solicitante, Datos de la Compra, Proveedor y Estado son obligatorios' });
  }
  if (!soloLetrasNumerosServer.test(numero_pedido)) {
    return res.status(400).json({ error: 'N° Pedido: solo letras y números' });
  }
  if (!soloLetrasMayusculasServer.test(tipo)) {
    return res.status(400).json({ error: 'Tipo: solo letras en mayúsculas' });
  }
  if (!letrasNumerosYEspacios.test(proveedor)) {
    return res.status(400).json({ error: 'Proveedor: solo letras, números y espacios' });
  }
  if (!fecha) return res.status(400).json({ error: 'Fecha obligatoria o inválida' });
  try {
    const { rows } = await pool.query(
      `INSERT INTO compras (fecha, numero_pedido, tipo, solicitante, datos_compra, proveedor, estado)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING ${SELECT_COMPRA}`,
      [fecha, numero_pedido, tipo, solicitante, datos_compra, proveedor, estado]
    );
    res.status(201).json(await conAvisoCompraActual(rows[0]));
  } catch (error) { manejarError(res, error); }
});

app.put('/api/compras/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  const fecha = normalizarFecha(req.body.fecha);
  const numero_pedido = normalizarTexto(req.body.numero_pedido).replace(/[^A-Za-z0-9]/g, '');
  const tipo = normalizarTexto(req.body.tipo).toUpperCase().replace(/[^A-ZÁÉÍÓÚÜÑ]/g, '');
  const solicitante = normalizarTexto(req.body.solicitante);
  const datos_compra = normalizarTexto(req.body.datos_compra);
  const proveedor = normalizarTexto(req.body.proveedor);
  const estado = normalizarTexto(req.body.estado);
  if (!numero_pedido || !tipo || !solicitante || !datos_compra || !proveedor || !estado) {
    return res.status(400).json({ error: 'N° Pedido, Tipo, Solicitante, Datos de la Compra, Proveedor y Estado son obligatorios' });
  }
  if (!soloLetrasNumerosServer.test(numero_pedido)) {
    return res.status(400).json({ error: 'N° Pedido: solo letras y números' });
  }
  if (!soloLetrasMayusculasServer.test(tipo)) {
    return res.status(400).json({ error: 'Tipo: solo letras en mayúsculas' });
  }
  if (!letrasNumerosYEspacios.test(proveedor)) {
    return res.status(400).json({ error: 'Proveedor: solo letras, números y espacios' });
  }
  if (!fecha) return res.status(400).json({ error: 'Fecha obligatoria o inválida' });
  try {
    const actualRes = await pool.query('SELECT estado FROM compras WHERE id=$1', [id]);
    if (!actualRes.rows.length) return res.status(404).json({ error: 'Compra no encontrada' });
    const estadoAnterior = normalizarTexto(actualRes.rows[0].estado);

    const finalizada = /^finalizada/i.test(estado);
    const { rows } = await pool.query(
      `UPDATE compras
       SET fecha=$1, numero_pedido=$2, tipo=$3, solicitante=$4, datos_compra=$5, proveedor=$6, estado=$7,
           aviso_finalizado_en = CASE WHEN $9::boolean THEN COALESCE(aviso_finalizado_en, NOW()) ELSE aviso_finalizado_en END,
           aviso_fecha = CASE WHEN $9::boolean THEN NULL ELSE aviso_fecha END,
           contador_dias = CASE WHEN $9::boolean THEN NULL ELSE contador_dias END
       WHERE id=$8
       RETURNING ${SELECT_COMPRA}`,
      [fecha, numero_pedido, tipo, solicitante, datos_compra, proveedor, estado, id, finalizada]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Compra no encontrada' });

    const compra = await conAvisoCompraActual(rows[0]);
    if (estadoAnterior !== estado) {
      try {
        const r = await enviarAvisoActualizacionCompra(compra);
        if (!r.enviado) {
          console.warn(`No se pudo enviar aviso de actualización de compra ${id}: ${r.motivo || 'error'}${r.error ? ' - ' + r.error : ''}`);
        }
      } catch (e) {
        console.error(`No se pudo enviar aviso de actualización de compra ${id}:`, e.message);
      }
    }

    res.json(compra);
  } catch (error) { manejarError(res, error); }
});

app.delete('/api/compras/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'ID inválido' });
  try {
    const { rowCount } = await pool.query('DELETE FROM compras WHERE id=$1', [id]);
    if (!rowCount) return res.status(404).json({ error: 'Compra no encontrada' });
    res.status(204).end();
  } catch (error) { manejarError(res, error); }
});

async function obtenerCorreoSeguimientoCompras() {
  const { rows } = await pool.query(
    `SELECT correo_liberacion
     FROM reservas
     WHERE COALESCE(NULLIF(TRIM(correo_liberacion), ''), '') <> ''
     ORDER BY id DESC
     LIMIT 1`
  );
  if (!rows.length) return '';
  return normalizarListaCorreos(rows[0].correo_liberacion) || '';
}

async function obtenerCorreoSolicitanteCompra(nombre) {
  const n = normalizarTexto(nombre);
  if (!n) return '';
  const { rows } = await pool.query(
    `SELECT correo FROM compras_solicitantes WHERE LOWER(TRIM(nombre)) = LOWER(TRIM($1)) ORDER BY id DESC LIMIT 1`,
    [n]
  );
  if (!rows.length) return '';
  return normalizarListaCorreos(rows[0].correo) || '';
}

async function enviarAvisoCompraNueva(compra, destinatario) {
  if (!destinatario) return { enviado: false, motivo: 'sin_correo_seguimiento' };
  const asunto = 'Aviso: Compra Nueva';
  const texto = [
    `Fecha: ${compra.fecha || ''}`,
    `Solicitante: ${compra.solicitante || ''}`,
    `Datos de la compra: ${compra.datos_compra || ''}`,
    `Proveedor: ${compra.proveedor || ''}`,
    `Estado: ${compra.estado || ''}`,
  ].join('\n');
  const resultado = await enviarCorreoGenerico({ to: destinatario, subject: asunto, text: texto, attachment: null });
  if (!resultado.enviado) return { ...resultado, destinatario };
  await pool.query('UPDATE compras SET aviso_nueva_enviado_en = NOW() WHERE id = $1 AND aviso_nueva_enviado_en IS NULL', [compra.id]);
  return { ...resultado, destinatario };
}

function estaCompraFinalizada(compra) {
  const estado = String((compra && compra.estado) || '').trim().toLowerCase();
  return Boolean(compra && compra.aviso_finalizado_en) || estado.startsWith('finalizada');
}

async function enviarSeguimientoAvisoCompra(compra, destinatario) {
  if (!destinatario) return { enviado: false, motivo: 'sin_correo_solicitante' };
  const asunto = 'Aviso: Seguimiento de Compra';
  const texto = [
    `Fecha: ${compra.fecha || ''}`,
    `Solicitante: ${compra.solicitante || ''}`,
    `Datos de la compra: ${compra.datos_compra || ''}`,
    `Proveedor: ${compra.proveedor || ''}`,
    `Estado: ${compra.estado || ''}`,
  ].join('\n');
  return await enviarCorreoGenerico({ to: destinatario, subject: asunto, text: texto, attachment: null });
}

async function enviarAvisoActualizacionCompra(compra) {
  const destinatario = await obtenerCorreoSeguimientoCompras();
  if (!destinatario) return { enviado: false, motivo: 'sin_correo_reservas' };
  const asunto = 'Aviso de Actualización de Compra';
  const texto = [
    `Fecha: ${compra.fecha || ''}`,
    `Solicitante: ${compra.solicitante || ''}`,
    `Datos de la compra: ${compra.datos_compra || ''}`,
    `Proveedor: ${compra.proveedor || ''}`,
    `Estado: ${compra.estado || ''}`,
  ].join('\n');
  return await enviarCorreoGenerico({ to: destinatario, subject: asunto, text: texto, attachment: null });
}

async function enviarSeguimientoPedido(pedido, destinatario) {
  const asunto = 'Aviso de Seguimiento';
  const texto = [
    `Número de solicitud: ${pedido.numero_pedido || ''}`,
    `Fecha: ${pedido.fecha || ''}`,
    `Solicitante: ${pedido.solicitante || ''}`,
    `Tipo de solicitud: ${pedido.tipo_solicitud || ''}`,
    `Descripción: ${pedido.descripcion || ''}`,
    `Estado: ${pedido.estado || ''}`,
  ].join('\n');
  return await enviarCorreoGenerico({ to: destinatario, subject: asunto, text: texto, attachment: null });
}

async function revisarSeguimientosPedidos() {
  try {
    const hoyIso = fechaHoyAsuncion();
    const { rows } = await pool.query(
      `SELECT id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, numero_pedido, solicitante, tipo_solicitud,
              descripcion, estado, TO_CHAR(seguimiento_proximo_envio,'YYYY-MM-DD') AS seguimiento_proximo_envio
       FROM pedidos
       WHERE estado = 'Enviada'
         AND seguimiento_proximo_envio IS NOT NULL
         AND seguimiento_proximo_envio <= $1::date
       ORDER BY id DESC`,
      [hoyIso]
    );
    for (const pedido of rows) {
      try {
        const correo = await obtenerCorreoSolicitanteCompra(pedido.solicitante);
        if (!correo) {
          console.warn(`Seguimiento de solicitud ${pedido.id}: sin correo para solicitante "${pedido.solicitante || ''}".`);
          continue;
        }
        const resultado = await enviarSeguimientoPedido(pedido, correo);
        if (!resultado.enviado) {
          console.warn(`No se pudo enviar seguimiento de solicitud ${pedido.id}: ${resultado.motivo || 'error'}${resultado.error ? ' - ' + resultado.error : ''}`);
          continue;
        }
        let proximo = normalizarFecha(pedido.seguimiento_proximo_envio);
        let guard = 0;
        while (proximo && proximo <= hoyIso && guard < 5000) {
          const sig = sumarDiasFecha(proximo, 3);
          if (!sig || sig === proximo) break;
          proximo = sig;
          guard++;
        }
        await pool.query(
          `UPDATE pedidos SET seguimiento_proximo_envio=$1 WHERE id=$2 AND estado='Enviada'`,
          [proximo, pedido.id]
        );
      } catch (error) {
        console.error(`No se pudo procesar seguimiento de solicitud ${pedido.id}:`, error.message);
      }
    }
  } catch (error) {
    console.error('Error revisando seguimientos de solicitudes:', error.message);
  }
}

app.post('/api/servicios/pdf', async (req, res) => {
  try {
    const ids = normalizarIds(req.body && req.body.ids);
    const params = [];
    let where = '';
    if (ids.length) { params.push(ids); where = 'WHERE id = ANY($1::bigint[])'; }
    const { rows } = await pool.query(
      `SELECT ${SELECT_SERVICIO} FROM servicios ${where} ORDER BY id DESC`,
      params
    );
    const filas = rows.map((r) => {
      const contador = r.aviso_fecha ? calcularContadorDias(r.aviso_fecha) : null;
      return {
        fecha_referencia: r.fecha_referencia || '',
        numero_solicitud: r.numero_solicitud || '',
        numero_pedido: r.numero_pedido || '',
        proveedor: r.proveedor || '',
        tipo_servicio: r.tipo_servicio || '',
        contador_dias: (contador ?? r.contador_dias ?? '')
      };
    });
    enviarPdfListado(res, {
      titulo: 'Listado de Servicios',
      subtitulo: `Generado: ${new Date().toLocaleString('es-PY')} · ${ids.length ? 'Seleccionados' : 'Listado completo'}`,
      columnas: [
        { key: 'fecha_referencia', label: 'FECHA REFERENCIA', w: 0.14 },
        { key: 'numero_solicitud', label: 'N° SOLICITUD', w: 0.16 },
        { key: 'numero_pedido', label: 'N° PEDIDO', w: 0.14 },
        { key: 'proveedor', label: 'PROVEEDOR', w: 0.24 },
        { key: 'tipo_servicio', label: 'TIPO SERVICIO', w: 0.22 },
        { key: 'contador_dias', label: 'CANT. DÍAS', w: 0.10 }
      ],
      filas,
      nombre: 'servicios.pdf'
    });
  } catch (error) { manejarError(res, error); }
});

app.post('/api/reservas/pdf', async (req, res) => {
  try {
    const ids = normalizarIds(req.body && req.body.ids);
    const params = [];
    let where = '';
    if (ids.length) { params.push(ids); where = 'WHERE id = ANY($1::bigint[])'; }
    const { rows } = await pool.query(
      `SELECT id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, solicitante, numero_reserva, centro_coste, destino,
              correo_liberacion, descripcion_material, codigo, creado_en
       FROM reservas ${where} ORDER BY id DESC`,
      params
    );
    const mapa = await cargarMaterialesReservas(rows.map((r) => r.id));
    const filas = rows.map((r) => {
      const materiales = mapa.get(String(r.id)) || [];
      return {
        fecha: r.fecha || '',
        solicitante: r.solicitante || '',
        numero_reserva: r.numero_reserva || '',
        centro_coste: r.centro_coste || '',
        destino: r.destino || '',
        materiales
      };
    });
    enviarPdfListado(res, {
      titulo: 'Listado de Reservas',
      subtitulo: `Generado: ${new Date().toLocaleString('es-PY')} · ${ids.length ? 'Seleccionados' : 'Listado completo'}`,
      columnas: [
        { key: 'fecha', label: 'FECHA', w: 0.10 },
        { key: 'solicitante', label: 'SOLICITANTE', w: 0.14 },
        { key: 'numero_reserva', label: 'N° RESERVA', w: 0.10 },
        { key: 'centro_coste', label: 'CENTRO COSTE', w: 0.10 },
        { key: 'destino', label: 'DESTINO', w: 0.16 },
        { key: 'materiales', label: 'MATERIALES', w: 0.40, tipo: 'materiales' }
      ],
      filas,
      nombre: 'reservas.pdf'
    });
  } catch (error) { manejarError(res, error); }
});

app.post('/api/pedidos/pdf', async (req, res) => {
  try {
    const ids = normalizarIds(req.body && req.body.ids);
    const params = [];
    let where = '';
    if (ids.length) { params.push(ids); where = 'WHERE id = ANY($1::bigint[])'; }
    const { rows } = await pool.query(
      `SELECT id, TO_CHAR(fecha,'DD/MM/YYYY') AS fecha, numero_pedido, solicitante, tipo_solicitud,
              descripcion, estado, creado_en
       FROM pedidos ${where} ORDER BY id DESC`,
      params
    );
    const filas = rows.map((r) => ({
      fecha: r.fecha || '',
      numero_pedido: r.numero_pedido || '',
      solicitante: r.solicitante || '',
      tipo_solicitud: r.tipo_solicitud || '',
      descripcion: r.descripcion || '',
      estado: r.estado || ''
    }));
    enviarPdfListado(res, {
      titulo: 'Listado de Pedidos',
      subtitulo: `Generado: ${new Date().toLocaleString('es-PY')} · ${ids.length ? 'Seleccionados' : 'Listado completo'}`,
      columnas: [
        { key: 'fecha', label: 'FECHA', w: 0.10 },
        { key: 'numero_pedido', label: 'N° SOLICITUD', w: 0.12 },
        { key: 'solicitante', label: 'SOLICITANTE', w: 0.16 },
        { key: 'tipo_solicitud', label: 'TIPO', w: 0.08 },
        { key: 'descripcion', label: 'DESCRIPCIÓN', w: 0.38 },
        { key: 'estado', label: 'ESTADO', w: 0.16 }
      ],
      filas,
      nombre: 'pedidos.pdf'
    });
  } catch (error) { manejarError(res, error); }
});

app.post('/api/compras/pdf', async (req, res) => {
  try {
    const ids = normalizarIds(req.body && req.body.ids);
    const params = [];
    let where = '';
    if (ids.length) { params.push(ids); where = 'WHERE id = ANY($1::bigint[])'; }
    const { rows } = await pool.query(
      `SELECT ${SELECT_COMPRA} FROM compras ${where} ORDER BY id DESC`,
      params
    );
    const filas = rows.map((r) => ({
      fecha: r.fecha || '',
      numero_pedido: r.numero_pedido || '',
      tipo: r.tipo || '',
      solicitante: r.solicitante || '',
      datos_compra: r.datos_compra || '',
      proveedor: r.proveedor || '',
      estado: r.estado || ''
    }));
    enviarPdfListado(res, {
      titulo: 'Listado de Compras',
      subtitulo: `Generado: ${new Date().toLocaleString('es-PY')} · ${ids.length ? 'Seleccionados' : 'Listado completo'}`,
      columnas: [
        { key: 'fecha', label: 'FECHA', w: 0.10 },
        { key: 'numero_pedido', label: 'N° PEDIDO', w: 0.13 },
        { key: 'tipo', label: 'TIPO', w: 0.08 },
        { key: 'solicitante', label: 'SOLICITANTE', w: 0.13 },
        { key: 'datos_compra', label: 'DATOS DE LA COMPRA', w: 0.28 },
        { key: 'proveedor', label: 'PROVEEDOR', w: 0.16 },
        { key: 'estado', label: 'ESTADO', w: 0.12 }
      ],
      filas,
      nombre: 'compras.pdf'
    });
  } catch (error) { manejarError(res, error); }
});

inicializarDb()
  .then(() => {
    const urlPublica = process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`;
    app.listen(port, '0.0.0.0', () => {
      console.log(`Controles escuchando en ${urlPublica}`);
    });
    const revisarTodo = async () => {
      await revisarAvisosVencidos();
      await revisarAvisosComprasNuevas();
      await revisarSeguimientosAvisoCompras();
      await revisarSeguimientosPedidos();
      await revisarAvisosCumpleanos();
      await revisarFelizCumpleanos();
    };
    revisarTodo().catch((error) => console.error('Error en revisión inicial:', error.message));
    setInterval(() => {
      revisarTodo().catch((error) => console.error('Error en revisión periódica:', error.message));
    }, 15 * 60 * 1000);
  })
  .catch((error) => {
    console.error('No se pudo inicializar la base de datos:', error.message);
    process.exit(1);
  });
