// Códigos de sala y token del líder, compartidos por 1Retro, 1Plan y 1Daily.
// El servidor valida el mismo formato (server/security.js).

// Sin caracteres que se confunden al dictarlos o leerlos (0/O, 1/I/L).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 8;
const CODE_RE = new RegExp(`^[${ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

// Aleatorio criptográfico y sin sesgo (descarta los bytes que no entran parejo en el alfabeto).
export function generateRoomCode() {
  const limit = 256 - (256 % ALPHABET.length);
  let code = '';
  while (code.length < ROOM_CODE_LENGTH) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) {
      if (b < limit && code.length < ROOM_CODE_LENGTH) code += ALPHABET[b % ALPHABET.length];
    }
  }
  return code;
}

// Lo que escribe la persona → código: mayúsculas y solo caracteres válidos.
export const normalizeRoomCode = (raw) =>
  String(raw || '').toUpperCase().replace(new RegExp(`[^${ALPHABET}]`, 'g'), '').slice(0, ROOM_CODE_LENGTH);

export const isRoomCode = (code) => CODE_RE.test(code);

// Token secreto del líder: lo crea quien abre la sala y queda en su navegador.
// Con él puede reconectarse como líder (recargar, cambiar de pestaña); el nombre ya no alcanza.
const tokenKey = (app, code) => `1scrum_${app}_leaderToken_${code}`;
const sessionTokens = new Map();

export function createLeaderToken(app, code) {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  try { localStorage.setItem(tokenKey(app, code), token); } catch { /* sin storage: solo dura esta pestaña */ }
  sessionTokens.set(tokenKey(app, code), token);
  return token;
}

export function getLeaderToken(app, code) {
  try {
    return localStorage.getItem(tokenKey(app, code)) || sessionTokens.get(tokenKey(app, code)) || undefined;
  } catch {
    return sessionTokens.get(tokenKey(app, code));
  }
}

