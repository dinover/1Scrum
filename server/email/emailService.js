import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM = process.env.FROM_EMAIL || 'onboarding@resend.dev';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'davo1995@gmail.com';
const BACKEND_URL = (process.env.BACKEND_URL || 'http://localhost:3001').replace(/\/$/, '');
const FRONTEND_URL = (() => {
  const raw = process.env.FRONTEND_URL || process.env.CORS_ORIGIN || 'http://localhost:3000';
  return raw.split(',')[0].trim().replace(/\/$/, '');
})();

export async function notificarNuevaSolicitud(solicitud) {
  const aprobarUrl = `${BACKEND_URL}/api/solicitudes/${solicitud.id}/aprobar?token=${solicitud.token}`;
  const rechazarUrl = `${BACKEND_URL}/api/solicitudes/${solicitud.id}/rechazar?token=${solicitud.token}`;

  return resend.emails.send({
    from: `1Scrum <${FROM}>`,
    to: ADMIN_EMAIL,
    subject: `[1Scrum] Nueva solicitud de ${solicitud.nombre}`,
    html: htmlAdminNuevaSolicitud(solicitud, aprobarUrl, rechazarUrl),
  });
}

export async function notificarAprobacion(solicitud) {
  return resend.emails.send({
    from: `1Scrum <${FROM}>`,
    to: solicitud.email,
    subject: `¡Tu acceso a 1Scrum fue aprobado! 🎉`,
    html: htmlAprobacion(solicitud, FRONTEND_URL),
  });
}

export async function notificarRechazo(solicitud) {
  return resend.emails.send({
    from: `1Scrum <${FROM}>`,
    to: solicitud.email,
    subject: `Actualización de tu solicitud a 1Scrum`,
    html: htmlRechazo(solicitud),
  });
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function htmlAdminNuevaSolicitud(s, aprobarUrl, rechazarUrl) {
  const fecha = new Date(s.creadoEn).toLocaleString('es-AR', {
    dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires',
  });
  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,0.12);">

        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#5B21B6 0%,#7C3AED 50%,#6D28D9 100%);padding:36px 40px;text-align:center;">
            <p style="color:white;margin:0;font-size:32px;font-weight:800;letter-spacing:-1px;">1Scrum</p>
            <p style="color:rgba(255,255,255,0.75);margin:8px 0 0;font-size:14px;font-weight:500;">Nueva solicitud de acceso</p>
          </td>
        </tr>

        <!-- Content -->
        <tr>
          <td style="padding:36px 40px;">
            <p style="color:#374151;font-size:16px;margin:0 0 24px;line-height:1.6;">
              Recibiste una nueva solicitud de acceso. Revisá los datos y tomá una acción.
            </p>

            <!-- Details card -->
            <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-radius:14px;border:1px solid #e5e7eb;">
              <tr><td style="padding:24px;">
                <p style="margin:0 0 16px;">
                  <span style="color:#6b7280;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;">NOMBRE</span><br>
                  <span style="color:#111827;font-size:17px;font-weight:600;">${esc(s.nombre)}</span>
                </p>
                <p style="margin:0 0 16px;">
                  <span style="color:#6b7280;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;">EMAIL</span><br>
                  <span style="color:#111827;font-size:17px;font-weight:600;">${esc(s.email)}</span>
                </p>
                ${s.empresa ? `<p style="margin:0 0 16px;">
                  <span style="color:#6b7280;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;">EMPRESA / EQUIPO</span><br>
                  <span style="color:#111827;font-size:17px;font-weight:600;">${esc(s.empresa)}</span>
                </p>` : ''}
                ${s.motivo ? `<p style="margin:0 0 16px;">
                  <span style="color:#6b7280;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;">MOTIVO</span><br>
                  <span style="color:#374151;font-size:15px;line-height:1.5;">${esc(s.motivo)}</span>
                </p>` : ''}
                <p style="margin:0;">
                  <span style="color:#6b7280;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;">FECHA</span><br>
                  <span style="color:#6b7280;font-size:14px;">${fecha}</span>
                </p>
              </td></tr>
            </table>

            <!-- Action buttons -->
            <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px;">
              <tr>
                <td width="50%" style="padding-right:8px;">
                  <a href="${aprobarUrl}" style="display:block;background:linear-gradient(135deg,#16a34a,#15803d);color:white;padding:16px;border-radius:14px;text-decoration:none;font-weight:700;font-size:16px;text-align:center;">
                    ✅&nbsp;&nbsp;Aprobar
                  </a>
                </td>
                <td width="50%" style="padding-left:8px;">
                  <a href="${rechazarUrl}" style="display:block;background:linear-gradient(135deg,#dc2626,#b91c1c);color:white;padding:16px;border-radius:14px;text-decoration:none;font-weight:700;font-size:16px;text-align:center;">
                    ❌&nbsp;&nbsp;Rechazar
                  </a>
                </td>
              </tr>
            </table>
            <p style="color:#9ca3af;font-size:12px;text-align:center;margin:16px 0 0;">
              Hacé click en un botón para procesar la solicitud y notificar al usuario.
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#f9fafb;padding:20px 40px;text-align:center;border-top:1px solid #e5e7eb;">
            <p style="color:#9ca3af;font-size:12px;margin:0;">1Scrum — Tu kit ágil, gratis y sin registro</p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function htmlAprobacion(s, frontendUrl) {
  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,0.12);">

        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#5B21B6 0%,#7C3AED 50%,#6D28D9 100%);padding:36px 40px;text-align:center;">
            <p style="color:white;margin:0;font-size:32px;font-weight:800;letter-spacing:-1px;">1Scrum</p>
            <p style="color:rgba(255,255,255,0.75);margin:8px 0 0;font-size:14px;font-weight:500;">Notificación de acceso</p>
          </td>
        </tr>

        <!-- Content -->
        <tr>
          <td style="padding:36px 40px;text-align:center;">
            <div style="font-size:56px;margin-bottom:16px;">🎉</div>
            <h1 style="color:#111827;font-size:26px;font-weight:800;margin:0 0 12px;">¡Tu acceso fue aprobado!</h1>
            <p style="color:#374151;font-size:16px;line-height:1.6;margin:0 0 32px;">
              Hola <strong>${esc(s.nombre)}</strong>, nos alegra tenerte en 1Scrum.<br>
              Ya podés entrar y usar todas las herramientas.
            </p>

            <a href="${frontendUrl}" style="display:inline-block;background:linear-gradient(135deg,#5B21B6,#7C3AED);color:white;padding:16px 40px;border-radius:14px;text-decoration:none;font-weight:700;font-size:17px;">
              Ir a 1Scrum →
            </a>

            <div style="margin-top:36px;background:#f9fafb;border-radius:14px;padding:20px;text-align:left;">
              <p style="color:#374151;font-size:14px;margin:0 0 10px;font-weight:600;">¿Qué podés hacer?</p>
              <p style="color:#6b7280;font-size:14px;margin:6px 0;">🔄 <strong>1Retro</strong> — Retrospectivas ágiles con votación</p>
              <p style="color:#6b7280;font-size:14px;margin:6px 0;">🃏 <strong>1Plan</strong> — Planning Poker con tu equipo</p>
              <p style="color:#6b7280;font-size:14px;margin:6px 0;">☀️ <strong>1Daily</strong> — Daily Standup con timer</p>
            </div>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#f9fafb;padding:20px 40px;text-align:center;border-top:1px solid #e5e7eb;">
            <p style="color:#9ca3af;font-size:12px;margin:0;">1Scrum — Tu kit ágil, gratis y sin registro</p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function htmlRechazo(s) {
  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,0.12);">

        <!-- Header -->
        <tr>
          <td style="background:linear-gradient(135deg,#5B21B6 0%,#7C3AED 50%,#6D28D9 100%);padding:36px 40px;text-align:center;">
            <p style="color:white;margin:0;font-size:32px;font-weight:800;letter-spacing:-1px;">1Scrum</p>
            <p style="color:rgba(255,255,255,0.75);margin:8px 0 0;font-size:14px;font-weight:500;">Notificación de acceso</p>
          </td>
        </tr>

        <!-- Content -->
        <tr>
          <td style="padding:36px 40px;">
            <h1 style="color:#111827;font-size:24px;font-weight:800;margin:0 0 16px;">Hola ${esc(s.nombre)},</h1>
            <p style="color:#374151;font-size:16px;line-height:1.6;margin:0 0 16px;">
              Gracias por tu interés en 1Scrum. Revisamos tu solicitud y por el momento no podemos darte acceso.
            </p>
            <p style="color:#6b7280;font-size:15px;line-height:1.6;margin:0;">
              Si creés que es un error o querés más información, respondé este email.
            </p>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#f9fafb;padding:20px 40px;text-align:center;border-top:1px solid #e5e7eb;">
            <p style="color:#9ca3af;font-size:12px;margin:0;">1Scrum — Tu kit ágil, gratis y sin registro</p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
