// server/namespaces/retro.js
// All Socket.io logic for 1Retro, mounted on the /retro namespace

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

// Clean up stale rooms every hour
setInterval(() => {
  const now = Date.now();
  const TWELVE_HOURS = 12 * 60 * 60 * 1000;
  rooms.forEach((room, roomId) => {
    if (now - room.createdAt > TWELVE_HOURS) {
      console.log(`[retro] expire     sala ${roomId} "${room.name || ''}" eliminada (12h sin actividad)`);
      rooms.delete(roomId);
    }
  });
}, 60 * 60 * 1000);

function generateHTMLExport(room) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Retrospectiva: ${room.name || 'Sin nombre'}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 1200px; margin: 0 auto; padding: 20px; background: #f5f5f5; }
    h1 { color: #333; border-bottom: 3px solid #4f46e5; padding-bottom: 10px; }
    .column { background: white; border-radius: 8px; padding: 20px; margin-bottom: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
    .column-title { font-size: 24px; font-weight: bold; margin-bottom: 15px; color: #4f46e5; }
    .card { background: #f9fafb; border-left: 4px solid #4f46e5; padding: 15px; margin-bottom: 10px; border-radius: 4px; }
    .card-meta { font-size: 12px; color: #666; margin-top: 8px; }
    .info { background: #e0e7ff; padding: 15px; border-radius: 8px; margin-bottom: 20px; }
  </style>
</head>
<body>
  <div class="info">
    <h1>Retrospectiva: ${room.name || 'Sin nombre'}</h1>
    <p><strong>Fecha:</strong> ${new Date(room.createdAt).toLocaleString('es-ES')}</p>
    <p><strong>Leader:</strong> ${room.leaderName}</p>
    <p><strong>Participantes:</strong> ${room.participants.map(p => p.name).join(', ')}</p>
  </div>
  ${room.columns.map(column => `
    <div class="column">
      <div class="column-title">${column.title}</div>
      ${column.cards.filter(c => c.status === 'confirmed').map(card => `
        <div class="card">
          <div>${card.text}</div>
          <div class="card-meta">Por: ${card.author} 👍 ${card.votes.up.length} 👎 ${card.votes.down.length}</div>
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
    console.log(`[retro] connect     ${socket.id}`);

    const hasActiveLeader = (room) => {
      if (!room?.participants) return false;
      return room.participants.some(p => {
        if (!p.isLeader) return false;
        const s = retro.sockets.get(p.id);
        return s && s.connected;
      });
    };

    socket.on('check-room', ({ roomId }, callback) => {
      if (callback) callback({ exists: rooms.has(roomId) });
    });

    socket.on('join-room', ({ roomId, userName, isLeader, retroName, retroStyle = 'classic' }) => {
      socket.join(roomId);

      if (!rooms.has(roomId) && !isLeader) {
        socket.emit('room-error', { message: 'Sala no encontrada o inactiva' });
        return;
      }

      if (isLeader && !rooms.has(roomId)) {
        rooms.set(roomId, {
          id: roomId,
          name: retroName || '',
          createdAt: Date.now(),
          leaderId: socket.id,
          leaderName: userName,
          participants: [],
          columns: getColumnsFromStyle(retroStyle),
          retroStyle,
          timer: { active: false, duration: 0, remaining: 0 },
          youtubeUrl: null,
          isActive: true
        });
        console.log(`[retro] create     sala ${roomId} "${retroName || ''}" por ${userName} [${retroStyle}]`);
      }

      const room = rooms.get(roomId);
      if (!room) return;

      if (!room.columns || room.columns.length === 0) {
        room.columns = getColumnsFromStyle(room.retroStyle || retroStyle || 'classic');
      }

      // Leader reconnection logic
      if (!room.leaderId && userName === room.leaderName) {
        room.leaderId = socket.id;
        isLeader = true;
      } else if (room.leaderId === socket.id) {
        isLeader = true;
      } else if (userName === room.leaderName && !hasActiveLeader(room)) {
        room.leaderId = socket.id;
        isLeader = true;
      } else if (isLeader && room.leaderId && room.leaderId !== socket.id) {
        isLeader = false;
      }

      room.participants = room.participants.filter(p => p.id !== socket.id);
      room.participants.push({
        id: socket.id,
        name: userName,
        isLeader: isLeader && room.leaderId === socket.id
      });

      socket.data.roomId = roomId;
      socket.data.userName = userName;
      socket.data.isLeader = isLeader && room.leaderId === socket.id;

      const role = socket.data.isLeader ? 'leader' : 'member';
      console.log(`[retro] join       ${userName} → sala ${roomId} (${role}, ${room.participants.length} en sala)`);

      socket.emit('room-state', { ...room, myRole: socket.data.isLeader ? 'leader' : 'member' });
      socket.to(roomId).emit('participant-joined', { id: socket.id, name: userName, isLeader: socket.data.isLeader });
      retro.to(roomId).emit('participants-updated', room.participants);
    });

    socket.on('update-retro-name', ({ roomId, name }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) {
        room.name = name;
        retro.to(roomId).emit('retro-name-updated', name);
      }
    });

    socket.on('add-column', ({ roomId, title }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) {
        const newColumn = {
          id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
          title: title || 'Nueva columna',
          cards: []
        };
        room.columns.push(newColumn);
        retro.to(roomId).emit('column-added', newColumn);
      }
    });

    socket.on('update-column-title', ({ roomId, columnId, title }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) {
        const column = room.columns.find(c => c.id === columnId);
        if (column) {
          column.title = title;
          retro.to(roomId).emit('column-title-updated', { columnId, title });
        }
      }
    });

    socket.on('delete-column', ({ roomId, columnId }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) {
        room.columns = room.columns.filter(c => c.id !== columnId);
        retro.to(roomId).emit('column-deleted', { columnId });
      }
    });

    socket.on('reorder-columns', ({ roomId, draggedColumnId, targetColumnId }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) {
        const draggedIndex = room.columns.findIndex(c => c.id === draggedColumnId);
        const targetIndex = room.columns.findIndex(c => c.id === targetColumnId);
        if (draggedIndex !== -1 && targetIndex !== -1 && draggedIndex !== targetIndex) {
          const [draggedColumn] = room.columns.splice(draggedIndex, 1);
          room.columns.splice(targetIndex, 0, draggedColumn);
          retro.to(roomId).emit('columns-reordered', room.columns);
        }
      }
    });

    socket.on('add-card', ({ roomId, columnId, text, image, anonymous }) => {
      const room = rooms.get(roomId);
      if (room) {
        const participant = room.participants.find(p => p.id === socket.id);
        const column = room.columns.find(c => c.id === columnId);
        if (column && participant && (text?.trim() || image)) {
          const newCard = {
            id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
            text: text?.trim() || '',
            image: image || null,
            author: anonymous ? 'Anónimo' : participant.name,
            authorId: socket.id,
            status: 'confirmed',
            votes: { up: [], down: [] },
            timestamp: Date.now()
          };
          column.cards.unshift(newCard);
          retro.to(roomId).emit('card-added', { columnId, card: newCard });
        }
      }
    });

    socket.on('update-card', ({ roomId, columnId, cardId, text, image }) => {
      const room = rooms.get(roomId);
      if (room) {
        const column = room.columns.find(c => c.id === columnId);
        const card = column?.cards.find(c => c.id === cardId);
        if (card && card.authorId === socket.id) {
          if (text !== undefined) card.text = text?.trim() || '';
          if (image !== undefined) card.image = image || null;
          retro.to(roomId).emit('card-updated', { columnId, card });
        }
      }
    });

    socket.on('delete-card', ({ roomId, columnId, cardId }) => {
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

    socket.on('vote-card', ({ roomId, columnId, cardId, voteType }) => {
      const room = rooms.get(roomId);
      if (room) {
        const column = room.columns.find(c => c.id === columnId);
        const card = column?.cards.find(c => c.id === cardId);
        if (card && card.status === 'confirmed') {
          card.votes.up = card.votes.up.filter(id => id !== socket.id);
          card.votes.down = card.votes.down.filter(id => id !== socket.id);
          if (voteType === 'up') card.votes.up.push(socket.id);
          else if (voteType === 'down') card.votes.down.push(socket.id);
          retro.to(roomId).emit('card-voted', { columnId, cardId, card });
        }
      }
    });

    socket.on('start-timer', ({ roomId, duration }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) {
        room.timer = {
          active: true,
          duration: duration * 60 * 1000,
          remaining: duration * 60 * 1000,
          startTime: Date.now()
        };
        retro.to(roomId).emit('timer-started', room.timer);

        const timerInterval = setInterval(() => {
          const r = rooms.get(roomId);
          if (!r || !r.timer.active) { clearInterval(timerInterval); return; }
          const elapsed = Date.now() - r.timer.startTime;
          r.timer.remaining = Math.max(0, r.timer.duration - elapsed);
          if (r.timer.remaining <= 0) {
            r.timer.active = false;
            retro.to(roomId).emit('timer-finished');
            clearInterval(timerInterval);
          } else {
            retro.to(roomId).emit('timer-update', r.timer.remaining);
          }
        }, 1000);
      }
    });

    socket.on('stop-timer', ({ roomId }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) {
        room.timer.active = false;
        retro.to(roomId).emit('timer-stopped');
      }
    });

    socket.on('update-youtube-url', ({ roomId, url }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) {
        room.youtubeUrl = url;
        retro.to(roomId).emit('youtube-url-updated', url);
      }
    });

    socket.on('youtube-play', ({ roomId }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) retro.to(roomId).emit('youtube-play-command');
    });

    socket.on('youtube-pause', ({ roomId }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) retro.to(roomId).emit('youtube-pause-command');
    });

    socket.on('sort-column-by-votes', ({ roomId, columnId }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) {
        const column = room.columns.find(c => c.id === columnId);
        if (column) {
          column.cards.sort((a, b) => (b.votes.up.length - b.votes.down.length) - (a.votes.up.length - a.votes.down.length));
          retro.to(roomId).emit('column-sorted', { columnId, cards: column.cards });
        }
      }
    });

    socket.on('end-retro', ({ roomId }) => {
      const room = rooms.get(roomId);
      if (room && room.leaderId === socket.id) {
        room.isActive = false;
        console.log(`[retro] end        sala ${roomId} "${room.name || ''}" terminada por ${socket.data.userName || room.leaderName} (${room.participants.length} participantes)`);
        const htmlExport = generateHTMLExport(room);
        retro.to(socket.id).emit('retro-ended', { htmlExport });
        retro.to(roomId).emit('retro-ended-notification');
        setTimeout(() => rooms.delete(roomId), 5000);
      }
    });

    socket.on('get-room-state', ({ roomId }) => {
      const room = rooms.get(roomId);
      if (room) socket.emit('room-state', { ...room, myRole: socket.data.isLeader ? 'leader' : 'member' });
    });

    socket.on('leave-room', ({ roomId }) => {
      if (!roomId) return;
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
