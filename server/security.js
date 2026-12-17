// server/security.js
// Límites y validaciones compartidos por los tres namespaces (retro, plan, daily).
// El repo es público: todo lo que entra por el socket se trata como no confiable.

// ── Códigos de sala ─────────────────────────────────────────────────────────
// 8 caracteres de un alfabeto sin ambiguos (sin 0/O, 1/I/L): 31^8 ≈ 8,5 × 10^11 combinaciones.
// Los genera el cliente con crypto.getRandomValues (src/shared/roomCode.js).
export const ROOM_CODE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;
export const isValidRoomCode = (code) => typeof code === 'string' && ROOM_CODE_RE.test(code);

// Token secreto del líder: 32 caracteres hex que el cliente guarda en su navegador.
const LEADER_TOKEN_RE = /^[a-f0-9]{32}$/;
export const isValidLeaderToken = (t) => typeof t === 'string' && LEADER_TOKEN_RE.test(t);

// ── Topes ───────────────────────────────────────────────────────────────────
export const LIMITS = {
  maxRoomsPerApp: 300,
  maxParticipants: 60,
  nameLength: 40,          // nombre de persona
  titleLength: 80,         // nombre de sala, título de columna, historia
  textLength: 2000,        // texto de una card o de un ítem
  maxColumns: 12,
  maxCardsPerRoom: 400,
  maxItemsPerUser: 30,
  imageLength: 1_000_000,    // base64; maxHttpBufferSize (server/index.js) deja 1.1 MB por mensaje para la imagen + el resto
  roomImageBytes: 12_000_000,
  totalImageBytes: 24_000_000, // entre todas las salas: el heap del contenedor es de 96 MB
};

// Acepta solo texto, recortado y sin caracteres de control (salvo saltos de línea).
export function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

// Imagen de card: data URL de imagen o URL http(s). Cualquier otra cosa se descarta.
const DATA_IMAGE_RE = /^data:image\/(png|jpe?g|gif|webp|bmp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
export function cleanImage(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > LIMITS.imageLength) return null;
  if (DATA_IMAGE_RE.test(value)) return value;
  try {
    const u = new URL(value);
    if ((u.protocol === 'https:' || u.protocol === 'http:') && value.length <= 2048) return value;
  } catch { /* no es URL */ }
  return null;
}

// ── HTML de los exports ─────────────────────────────────────────────────────
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);

// ── Rate limits ─────────────────────────────────────────────────────────────
// IP real del cliente: detrás de Caddy llega en X-Forwarded-For.
export function clientIp(socket) {
  const fwd = socket.handshake.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  return socket.handshake.address || 'unknown';
}

// Ventana fija por clave: true si todavía hay cupo.
export function createRateLimiter({ max, windowMs }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    hits.forEach((v, k) => { if (now - v.start > windowMs) hits.delete(k); });
  }, windowMs).unref();
  return (key) => {
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now - entry.start > windowMs) {
      hits.set(key, { start: now, count: 1 });
      return true;
    }
    entry.count += 1;
    return entry.count <= max;
  };
}

// Buscar salas por código (check-room / check-session / unirse): frena a quien quiera barrer códigos.
export const lookupLimiter = createRateLimiter({ max: 20, windowMs: 60_000 });
// Crear salas: evita que una sola IP llene la memoria.
export const createLimiter = createRateLimiter({ max: 10, windowMs: 10 * 60_000 });

// Cualquier evento: corta inundaciones desde un mismo socket.
export function eventFloodGuard(socket, { max = 120, windowMs = 10_000 } = {}) {
  let start = Date.now();
  let count = 0;
  socket.use((_packet, next) => {
    const now = Date.now();
    if (now - start > windowMs) { start = now; count = 0; }
    count += 1;
    if (count > max) return; // se descarta en silencio
    next();
  });
}

// Peso aproximado de las imágenes de una sala (para los topes de memoria).
export function roomImageBytes(room) {
  let total = 0;
  for (const column of room.columns || []) {
    for (const card of column.cards || []) total += card.image ? card.image.length : 0;
  }
  return total;
}

// ── Handlers a prueba de payloads raros ─────────────────────────────────────
// Un handler que tira una excepción (por ejemplo, desestructurar un payload null) tumba todo el
// proceso. Esto envuelve cada socket.on del socket para que el error quede en el log y nada más.
// Hay que llamarlo antes de registrar los handlers.
export function guardSocket(socket, label) {
  const on = socket.on.bind(socket);
  socket.on = (event, handler) => on(event, (...args) => {
    try {
      return handler(...args);
    } catch (err) {
      console.error(`[${label}] error en "${event}" desde ${socket.id}: ${err.message}`);
    }
  });
  eventFloodGuard(socket);
}

// Payload como objeto, aunque llegue null, un número o nada.
export const asObject = (payload) => (payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {});
