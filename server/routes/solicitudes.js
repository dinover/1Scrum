import { Router } from 'express';
import { randomUUID } from 'crypto';
import {
  notificarNuevaSolicitud,
  notificarAprobacion,
  notificarRechazo,
} from '../email/emailService.js';

const router = Router();

// In-memory store — persiste mientras el servidor esté corriendo
const solicitudes = new Map();

// POST /api/solicitudes — nueva solicitud de acceso
router.post('/', async (req, res) => {
  const { nombre, email, empresa, motivo } = req.body;

  if (!nombre?.trim() || !email?.trim()) {
    return res.status(400).json({ error: 'Nombre y email son requeridos' });
  }

  const emailNorm = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(emailNorm)) {
    return res.status(400).json({ error: 'Email inválido' });
  }

  // Evitar duplicados pendientes
  for (const s of solicitudes.values()) {
    if (s.email === emailNorm && s.estado === 'pendiente') {
      return res.status(409).json({ error: 'Ya existe una solicitud pendiente con este email' });
    }
  }

  const solicitud = {
    id: randomUUID(),
    token: randomUUID(),
    nombre: nombre.trim(),
    email: emailNorm,
    empresa: empresa?.trim() || null,
    motivo: motivo?.trim() || null,
    estado: 'pendiente',
    creadoEn: new Date().toISOString(),
  };

  solicitudes.set(solicitud.id, solicitud);
  console.log(`[solicitudes] Nueva solicitud: ${solicitud.nombre} <${solicitud.email}>`);

  try {
    await notificarNuevaSolicitud(solicitud);
    console.log(`[solicitudes] Email enviado al admin`);
  } catch (err) {
    console.error('[solicitudes] Error enviando email al admin:', err.message);
  }

  res.status(201).json({ ok: true });
});

// GET /api/solicitudes/:id/aprobar?token=xxx — aprobar desde el email
router.get('/:id/aprobar', async (req, res) => {
  const solicitud = solicitudes.get(req.params.id);
  if (!solicitud) return res.status(404).send(paginaRespuesta('error', 'Solicitud no encontrada'));
  if (solicitud.token !== req.query.token) return res.status(403).send(paginaRespuesta('error', 'Token inválido'));

  if (solicitud.estado !== 'pendiente') {
    return res.send(paginaRespuesta('info', `Esta solicitud ya fue ${solicitud.estado}`, solicitud));
  }

  solicitud.estado = 'aprobado';
  console.log(`[solicitudes] Aprobada: ${solicitud.nombre} <${solicitud.email}>`);

  try {
    await notificarAprobacion(solicitud);
    console.log(`[solicitudes] Email de aprobación enviado a ${solicitud.email}`);
  } catch (err) {
    console.error('[solicitudes] Error enviando email de aprobación:', err.message);
  }

  res.send(paginaRespuesta('aprobado', '¡Solicitud aprobada!', solicitud));
});

// GET /api/solicitudes/:id/rechazar?token=xxx — rechazar desde el email
router.get('/:id/rechazar', async (req, res) => {
  const solicitud = solicitudes.get(req.params.id);
  if (!solicitud) return res.status(404).send(paginaRespuesta('error', 'Solicitud no encontrada'));
  if (solicitud.token !== req.query.token) return res.status(403).send(paginaRespuesta('error', 'Token inválido'));

  if (solicitud.estado !== 'pendiente') {
    return res.send(paginaRespuesta('info', `Esta solicitud ya fue ${solicitud.estado}`, solicitud));
  }

  solicitud.estado = 'rechazado';
  console.log(`[solicitudes] Rechazada: ${solicitud.nombre} <${solicitud.email}>`);

  try {
    await notificarRechazo(solicitud);
    console.log(`[solicitudes] Email de rechazo enviado a ${solicitud.email}`);
  } catch (err) {
    console.error('[solicitudes] Error enviando email de rechazo:', err.message);
  }

  res.send(paginaRespuesta('rechazado', 'Solicitud rechazada', solicitud));
});

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function paginaRespuesta(tipo, titulo, solicitud) {
  const config = {
    aprobado: { icon: '✅', color: '#16a34a', bg: '#dcfce7', msg: `Email enviado a <strong>${esc(solicitud?.email)}</strong>` },
    rechazado: { icon: '❌', color: '#dc2626', bg: '#fee2e2', msg: `Email enviado a <strong>${esc(solicitud?.email)}</strong>` },
    info:      { icon: 'ℹ️', color: '#ca8a04', bg: '#fef9c3', msg: `No se requiere acción.` },
    error:     { icon: '⚠️', color: '#dc2626', bg: '#fee2e2', msg: '' },
  };
  const c = config[tipo] || config.error;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${esc(titulo)} — 1Scrum</title>
</head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:linear-gradient(135deg,#5B21B6,#7C3AED);min-height:100vh;display:flex;align-items:center;justify-content:center;">
  <div style="background:white;border-radius:24px;padding:48px 40px;max-width:440px;width:90%;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,0.25);">
    <div style="font-size:52px;margin-bottom:20px;">${c.icon}</div>
    <p style="color:#5B21B6;font-weight:800;font-size:28px;margin:0 0 8px;letter-spacing:-0.5px;">1Scrum</p>
    <h1 style="color:#111827;font-size:22px;font-weight:700;margin:0 0 16px;">${esc(titulo)}</h1>
    ${solicitud?.nombre ? `<div style="background:${c.bg};border-radius:12px;padding:16px;margin:0 0 16px;text-align:left;">
      <p style="margin:0 0 6px;color:#374151;font-size:14px;"><strong>Usuario:</strong> ${esc(solicitud.nombre)}</p>
      <p style="margin:0;color:#374151;font-size:14px;"><strong>Email:</strong> ${esc(solicitud.email)}</p>
    </div>` : ''}
    <p style="color:#6b7280;font-size:14px;margin:0 0 24px;">${c.msg}</p>
    <p style="color:#9ca3af;font-size:13px;margin:0;">Podés cerrar esta ventana.</p>
  </div>
</body>
</html>`;
}

export default router;
