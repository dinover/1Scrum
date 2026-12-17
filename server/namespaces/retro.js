// server/namespaces/retro.js
// All Socket.io logic for 1Retro, mounted on the /retro namespace

import {
  LIMITS, asObject, cleanImage, cleanText, clientIp, createLimiter, escapeHtml, guardSocket,
  isValidLeaderToken, isValidRoomCode, lookupLimiter, roomImageBytes
} from '../security.js';


const RETRO_STYLES = {
  classic: {
    id: 'classic',
    columns: [
      { id: 'continue', title: '➡️ Continue', cards: [] },
      { id: 'stop', title: '🛑 Stop', cards: [] },
      { id: 'start', title: '🚀 Start', cards: [] }
    ]
  },
  likedLearnedLacked: {
    id: 'likedLearnedLacked',
    columns: [
      { id: 'liked', title: '👍 Me gustó', cards: [] },
      { id: 'learned', title: '📚 Aprendí', cards: [] },
      { id: 'lacked', title: '❓ Faltó', cards: [] }
    ]
  },
  madSadGlad: {
    id: 'madSadGlad',
    columns: [
      { id: 'mad', title: '😠 Enojado', cards: [] },
      { id: 'sad', title: '😢 Triste', cards: [] },
      { id: 'glad', title: '😊 Contento', cards: [] }
    ]
  },
  sailboat: {
    id: 'sailboat',
    columns: [
      { id: 'anchors', title: '⚓ Anclas', cards: [] },
      { id: 'risks', title: '🌊 Riscos', cards: [] },
      { id: 'wind', title: '💨 Viento', cards: [] },
      { id: 'island', title: '🏝️ Isla', cards: [] }
    ]
  }
};

const getColumnsFromStyle = (styleId) => {
  const style = RETRO_STYLES[styleId] || RETRO_STYLES.classic;
  return JSON.parse(JSON.stringify(style.columns));
};


const rooms = new Map();
const timers = new Map(); // roomId → intervalo del timer (fuera del objeto sala, que se manda por el socket)

function stopTimer(roomId) {
  const t = timers.get(roomId);
  if (t) { clearInterval(t); timers.delete(roomId); }
}

function deleteRoom(roomId) {
  stopTimer(roomId);
  rooms.delete(roomId);
}

// Clean up stale rooms every hour
setInterval(() => {
  const now = Date.now();
  const TWELVE_HOURS = 12 * 60 * 60 * 1000;
  rooms.forEach((room, roomId) => {
    if (now - room.createdAt > TWELVE_HOURS) {
      console.log(`[retro] expire     sala ${roomId} "${room.name || ''}" eliminada (12h sin actividad)`);
      deleteRoom(roomId);
    }
  });
}, 60 * 60 * 1000);

// Lo que ven los clientes: todo menos el token del líder.
function publicRoom(room) {
  const { leaderToken, ...rest } = room;
  return rest;
}

function totalImageBytes() {
  let total = 0;
  rooms.forEach((room) => { total += roomImageBytes(room); });
  return total;
}

const cardCount = (room) => room.columns.reduce((n, c) => n + c.cards.length, 0);

function generateHTMLExport(room) {
  const e = escapeHtml;
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Retrospectiva: ${e(room.name || 'Sin nombre')}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 1200px; margin: 0 auto; padding: 20px; background: #f5f5f5; }
    h1 { color: #333; border-bottom: 3px solid #4f46e5; padding-bottom: 10px; }
    .column { background: white; border-radius: 8px; padding: 20px; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
    .column-title { font-size: 24px; font-weight: bold; margin-bottom: 15px; color: #4f46e5; }
    .card { background: #f9fafb; border-left: 4px solid #4f46e5; padding: 15px; margin-bottom: 10px; border-radius: 4px; white-space: pre-wrap; }
    .card-meta { font-size: 12px; color: #666; margin-top: 8px; }
    .info { background: #e0e7ff; padding: 15px; border-radius: 8px; margin-bottom: 20px; }
  </style>
</head>
<body>
  <div class="info">
    <h1>Retrospectiva: ${e(room.name || 'Sin nombre')}</h1>
    <p><strong>Fecha:</strong> ${e(new Date(room.createdAt).toLocaleString('es-ES'))}</p>
    <p><strong>Leader:</strong> ${e(room.leaderName)}</p>
    <p><strong>Participantes:</strong> ${room.participants.map(p => e(p.name)).join(', ')}</p>
  </div>
  ${room.columns.map(column => `
    <div class="column">
      <div class="column-title">${e(column.title)}</div>
      ${column.cards.filter(c => c.status === 'confirmed').map(card => `
        <div class="card">
          <div>${e(card.text)}</div>
          <div class="card-meta">Por: ${e(card.author)} 👍 ${card.votes.up.length} 👎 ${card.votes.down.length}</div>
        </div>
      `).join('')}
    </div>
  `).join('')}
</body>
</html>`;
}

export function registerRetroNamespace(io) {
  const retro = io.of('/retro');

  retro.on('connection', (socket) => {
    guardSocket(socket, 'retro');
    console.log(`[retro] connect     ${socket.id}`);

    const isMember = (room) => !!room && room.participants.some(p => p.id === socket.id);
    const isLeaderOf = (room) => !!room && room.leaderId === socket.id;

    socket.on('check-room', (payload, callback) => {
      if (typeof callback !== 'function') return;
      const { roomId } = asObject(payload);
      if (!lookupLimiter(clientIp(socket))) return callback({ exists: false, rateLimited: true });
      callback({ exists: isValidRoomCode(roomId) && rooms.has(roomId) });
    });

    socket.on('join-room', (payload) => {
      const { roomId, isLeader, leaderToken, retroStyle } = asObject(payload);
      const userName = cleanText(asObject(payload).userName, LIMITS.nameLength) || 'Anónimo';
      const retroName = cleanText(asObject(payload).retroName, LIMITS.titleLength);

      if (!isValidRoomCode(roomId)) {
        socket.emit('room-error', { message: 'Código de sala inválido' });
        return;
      }

      const ip = clientIp(socket);
      let room = rooms.get(roomId);

      if (!room) {
        // Solo crea la sala quien trae un token de líder (el que la creó desde su navegador).
        if (!isLeader || !isValidLeaderToken(leaderToken)) {
          lookupLimiter(ip);
          socket.emit('room-error', { message: 'Sala no encontrada o inactiva' });
          return;
        }
        if (rooms.size >= LIMITS.maxRoomsPerApp || !createLimiter(ip)) {
          socket.emit('room-error', { message: 'No se pueden crear más salas por ahora. Probá en unos minutos.' });
          return;
        }
        const style = RETRO_STYLES[retroStyle] ? retroStyle : 'classic';
        room = {
          id: roomId,
          name: retroName,
          createdAt: Date.now(),
          leaderId: socket.id,
          leaderToken,
          leaderName: userName,
          participants: [],
          columns: getColumnsFromStyle(style),
          retroStyle: style,
          timer: { active: false, duration: 0, remaining: 0 },
          youtubeUrl: null,
          isActive: true
        };
        rooms.set(roomId, room);
        console.log(`[retro] create     sala ${roomId} "${retroName}" por ${userName} [${style}]`);
      }

      const alreadyIn = isMember(room);
      if (!alreadyIn && room.participants.length >= LIMITS.maxParticipants) {
        socket.emit('room-error', { message: 'La sala está llena' });
        return;
      }

      // El rol de líder lo da el token secreto, no el nombre: sirve para reconectarse o cambiar de pestaña.
      if (isValidLeaderToken(leaderToken) && leaderToken === room.leaderToken) {
        room.leaderId = socket.id;
        room.leaderName = userName;
      }
      const amLeader = room.leaderId === socket.id;

      socket.join(roomId);
      room.participants = room.participants.filter(p => p.id !== socket.id);
      room.participants.push({ id: socket.id, name: userName, isLeader: amLeader });

      socket.data.roomId = roomId;
      socket.data.userName = userName;
      socket.data.isLeader = amLeader;

      console.log(`[retro] join       ${userName} → sala ${roomId} (${amLeader ? 'leader' : 'member'}, ${room.participants.length} en sala)`);

      socket.emit('room-state', { ...publicRoom(room), myRole: amLeader ? 'leader' : 'member' });
      socket.to(roomId).emit('participant-joined', { id: socket.id, name: userName, isLeader: amLeader });
      retro.to(roomId).emit('participants-updated', room.participants);
    });

    socket.on('update-retro-name', (payload) => {
      const { roomId } = asObject(payload);
      const room = rooms.get(roomId);
      if (isLeaderOf(room)) {
        room.name = cleanText(asObject(payload).name, LIMITS.titleLength);
        retro.to(roomId).emit('retro-name-updated', room.name);
      }
    });

    socket.on('add-column', (payload) => {
      const { roomId } = asObject(payload);
      const room = rooms.get(roomId);
      if (isLeaderOf(room) && room.columns.length < LIMITS.maxColumns) {
        const newColumn = {
          id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
          title: cleanText(asObject(payload).title, LIMITS.titleLength) || 'Nueva columna',
          cards: []
        };
        room.columns.push(newColumn);
        retro.to(roomId).emit('column-added', newColumn);
      }
    });

    socket.on('update-column-title', (payload) => {
      const { roomId, columnId } = asObject(payload);
      const room = rooms.get(roomId);
      if (isLeaderOf(room)) {
        const column = room.columns.find(c => c.id === columnId);
        if (column) {
          column.title = cleanText(asObject(payload).title, LIMITS.titleLength);
          retro.to(roomId).emit('column-title-updated', { columnId, title: column.title });
        }
      }
    });

    socket.on('delete-column', (payload) => {
      const { roomId, columnId } = asObject(payload);
      const room = rooms.get(roomId);
      if (isLeaderOf(room)) {
        room.columns = room.columns.filter(c => c.id !== columnId);
        retro.to(roomId).emit('column-deleted', { columnId });
      }
    });

    socket.on('reorder-columns', (payload) => {
      const { roomId, draggedColumnId, targetColumnId } = asObject(payload);
      const room = rooms.get(roomId);
      if (isLeaderOf(room)) {
        const draggedIndex = room.columns.findIndex(c => c.id === draggedColumnId);
        const targetIndex = room.columns.findIndex(c => c.id === targetColumnId);
        if (draggedIndex !== -1 && targetIndex !== -1 && draggedIndex !== targetIndex) {
          const [draggedColumn] = room.columns.splice(draggedIndex, 1);
          room.columns.splice(targetIndex, 0, draggedColumn);
          retro.to(roomId).emit('columns-reordered', room.columns);
        }
      }
    });

    // null = la imagen no entra (inválida o sin lugar en memoria); undefined = no se mandó imagen
    const acceptImage = (room, raw, replacing = 0) => {
      if (raw === undefined || raw === null || raw === '') return undefined;
      const image = cleanImage(raw);
      if (!image) return null;
      const extra = image.length - replacing;
      if (roomImageBytes(room) + extra > LIMITS.roomImageBytes || totalImageBytes() + extra > LIMITS.totalImageBytes) {
        socket.emit('room-error', { message: 'No hay lugar para más imágenes en esta sala', soft: true });
        return null;
      }
      return image;
    };

    socket.on('add-card', (payload) => {
      const { roomId, columnId, anonymous } = asObject(payload);
      const room = rooms.get(roomId);
      if (!room) return;
      const participant = room.participants.find(p => p.id === socket.id);
      const column = room.columns.find(c => c.id === columnId);
      if (!column || !participant || cardCount(room) >= LIMITS.maxCardsPerRoom) return;

      const text = cleanText(asObject(payload).text, LIMITS.textLength);
      const image = acceptImage(room, asObject(payload).image);
      if (!text && !image) return;

      const newCard = {
        id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
        text,
        image: image || null,
        author: anonymous ? 'Anónimo' : participant.name,
        authorId: socket.id,
        status: 'confirmed',
        votes: { up: [], down: [] },
        timestamp: Date.now()
      };
      column.cards.unshift(newCard);
      retro.to(roomId).emit('card-added', { columnId, card: newCard });
    });

    socket.on('update-card', (payload) => {
      const { roomId, columnId, cardId } = asObject(payload);
      const room = rooms.get(roomId);
      if (!room) return;
      const column = room.columns.find(c => c.id === columnId);
      const card = column?.cards.find(c => c.id === cardId);
      if (!card || card.authorId !== socket.id) return;

      const { text, image } = asObject(payload);
      if (text !== undefined) card.text = cleanText(text, LIMITS.textLength);
      if (image !== undefined) {
        if (!image) card.image = null;
        else {
          const accepted = acceptImage(room, image, card.image ? card.image.length : 0);
          if (accepted) card.image = accepted;
        }
      }
      retro.to(roomId).emit('card-updated', { columnId, card });
    });

    socket.on('delete-card', (payload) => {
      const { roomId, columnId, cardId } = asObject(payload);
      const room = rooms.get(roomId);
      if (room) {
        const column = room.columns.find(c => c.id === columnId);
        const card = column?.cards.find(c => c.id === cardId);
        if (card && card.authorId === socket.id) {
          column.cards = column.cards.filter(c => c.id !== cardId);
          retro.to(roomId).emit('card-deleted', { columnId, cardId });
        }
      }
    });

    socket.on('vote-card', (payload) => {
      const { roomId, columnId, cardId, voteType } = asObject(payload);
      const room = rooms.get(roomId);
      if (!isMember(room)) return;
      const column = room.columns.find(c => c.id === columnId);
      const card = column?.cards.find(c => c.id === cardId);
      if (card && card.status === 'confirmed') {
        card.votes.up = card.votes.up.filter(id => id !== socket.id);
        card.votes.down = card.votes.down.filter(id => id !== socket.id);
        if (voteType === 'up') card.votes.up.push(socket.id);
        else if (voteType === 'down') card.votes.down.push(socket.id);
        retro.to(roomId).emit('card-voted', { columnId, cardId, card });
      }
    });

    socket.on('start-timer', (payload) => {
      const { roomId } = asObject(payload);
      const room = rooms.get(roomId);
      if (!isLeaderOf(room)) return;
      const minutes = Math.min(120, Math.max(1, Number(asObject(payload).duration) || 5));
      room.timer = {
        active: true,
        duration: minutes * 60 * 1000,
        remaining: minutes * 60 * 1000,
        startTime: Date.now()
      };
      retro.to(roomId).emit('timer-started', room.timer);

      stopTimer(roomId);
      timers.set(roomId, setInterval(() => {
        const r = rooms.get(roomId);
        if (!r || !r.timer.active) { stopTimer(roomId); return; }
        const elapsed = Date.now() - r.timer.startTime;
        r.timer.remaining = Math.max(0, r.timer.duration - elapsed);
        if (r.timer.remaining <= 0) {
          r.timer.active = false;
          retro.to(roomId).emit('timer-finished');
          stopTimer(roomId);
        } else {
          retro.to(roomId).emit('timer-update', r.timer.remaining);
        }
      }, 1000));
    });

    socket.on('stop-timer', (payload) => {
      const { roomId } = asObject(payload);
      const room = rooms.get(roomId);
      if (isLeaderOf(room)) {
        room.timer.active = false;
        stopTimer(roomId);
        retro.to(roomId).emit('timer-stopped');
      }
    });

    socket.on('update-youtube-url', (payload) => {
      const { roomId, url } = asObject(payload);
      const room = rooms.get(roomId);
      if (isLeaderOf(room)) {
        room.youtubeUrl = url ? cleanText(url, 300) || null : null;
        retro.to(roomId).emit('youtube-url-updated', room.youtubeUrl);
      }
    });

    socket.on('youtube-play', (payload) => {
      const { roomId } = asObject(payload);
      if (isLeaderOf(rooms.get(roomId))) retro.to(roomId).emit('youtube-play-command');
    });

    socket.on('youtube-pause', (payload) => {
      const { roomId } = asObject(payload);
      if (isLeaderOf(rooms.get(roomId))) retro.to(roomId).emit('youtube-pause-command');
    });

    socket.on('sort-column-by-votes', (payload) => {
      const { roomId, columnId } = asObject(payload);
      const room = rooms.get(roomId);
      if (isLeaderOf(room)) {
        const column = room.columns.find(c => c.id === columnId);
        if (column) {
          column.cards.sort((a, b) => (b.votes.up.length - b.votes.down.length) - (a.votes.up.length - a.votes.down.length));
          retro.to(roomId).emit('column-sorted', { columnId, cards: column.cards });
        }
      }
    });

    socket.on('end-retro', (payload) => {
      const { roomId } = asObject(payload);
      const room = rooms.get(roomId);
      if (isLeaderOf(room)) {
        room.isActive = false;
        console.log(`[retro] end        sala ${roomId} "${room.name || ''}" terminada por ${socket.data.userName || room.leaderName} (${room.participants.length} participantes)`);
        const htmlExport = generateHTMLExport(room);
        retro.to(socket.id).emit('retro-ended', { htmlExport });
        retro.to(roomId).emit('retro-ended-notification');
        stopTimer(roomId);
        setTimeout(() => deleteRoom(roomId), 5000);
      }
    });

    socket.on('get-room-state', (payload) => {
      const { roomId } = asObject(payload);
      const room = rooms.get(roomId);
      if (isMember(room)) socket.emit('room-state', { ...publicRoom(room), myRole: isLeaderOf(room) ? 'leader' : 'member' });
    });

    socket.on('leave-room', (payload) => {
      const { roomId } = asObject(payload);
      const room = rooms.get(roomId);
      if (room) {
        const wasLeader = room.leaderId === socket.id;
        const before = room.participants.length;
        room.participants = room.participants.filter(p => p.id !== socket.id);
        if (room.participants.length < before) {
          if (wasLeader) room.leaderId = null;
          socket.leave(roomId);
          socket.data.roomId = null;
          socket.data.isLeader = false;
          socket.to(roomId).emit('participants-updated', room.participants);
        }
      }
    });

    socket.on('disconnect', () => {
      const name = socket.data.userName || socket.id;
      if (socket.data.roomId) {
        const room = rooms.get(socket.data.roomId);
        if (room) {
          room.participants = room.participants.filter(p => p.id !== socket.id);
          console.log(`[retro] disconnect  ${name} ← sala ${socket.data.roomId} (${room.participants.length} en sala)`);
          retro.to(socket.data.roomId).emit('participants-updated', room.participants);
        } else {
          console.log(`[retro] disconnect  ${name} (sala ya no existe)`);
        }
      } else {
        console.log(`[retro] disconnect  ${name} (sin sala)`);
      }
    });
  });

  console.log('[retro] namespace registered at /retro');
}
