// server/namespaces/daily.js
// All Socket.io logic for 1Daily, mounted on the /daily namespace

import {
  LIMITS, asObject, cleanText, clientIp, createLimiter, escapeHtml, guardSocket, isValidLeaderToken, isValidRoomCode, lookupLimiter
} from '../security.js';

const sessions = new Map();

setInterval(() => {
  const now = Date.now();
  const TWELVE_HOURS = 12 * 60 * 60 * 1000;
  sessions.forEach((session, sessionId) => {
    if (now - session.createdAt > TWELVE_HOURS) {
      clearSessionTimer(session);
      console.log(`[daily] expire     sesión ${sessionId} "${session.name || ''}" eliminada (12h sin actividad)`);
      sessions.delete(sessionId);
    }
  });
}, 60 * 60 * 1000);

function clearSessionTimer(session) {
  if (session.timer.intervalId) {
    clearInterval(session.timer.intervalId);
    session.timer.intervalId = null;
  }
  session.timer.active = false;
}

function startSessionTimer(session, ns, sessionId, onFinish) {
  clearSessionTimer(session);
  session.timer.active = true;
  session.timer.intervalId = setInterval(() => {
    const s = sessions.get(sessionId);
    if (!s || !s.timer.active) return;
    s.timer.remaining = Math.max(0, s.timer.remaining - 1);
    ns.to(sessionId).emit('timer-tick', s.timer.remaining);
    if (s.timer.remaining <= 0) {
      clearSessionTimer(s);
      onFinish();
    }
  }, 1000);
}

function computeSlotSeconds(durationMinutes, numParticipants) {
  const totalSeconds = durationMinutes * 60;
  const numSlots = Math.max(1, numParticipants) + 1; // 1 prep + 1 per participant
  return Math.ceil(totalSeconds / numSlots);
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function generateHTMLExport(session) {
  const slotSec = session.slotSeconds;
  const e = escapeHtml;
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Daily: ${e(session.name || 'Sin nombre')}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 900px; margin: 0 auto; padding: 20px; background: #fffbeb; }
    h1 { color: #92400e; border-bottom: 3px solid #f59e0b; padding-bottom: 10px; }
    .info { background: #fef3c7; padding: 15px; border-radius: 8px; margin-bottom: 20px; color: #78350f; }
    .user-card { background: white; border-radius: 12px; padding: 20px; margin-bottom: 16px; box-shadow: 0 2px 8px rgba(0,0,0,0.08); border-left: 5px solid #f59e0b; }
    .user-name { font-size: 20px; font-weight: bold; color: #78350f; margin-bottom: 8px; display: flex; align-items: center; gap: 10px; }
    .order-badge { background: #f59e0b; color: white; border-radius: 50%; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 15px; flex-shrink: 0; }
    .user-time { font-size: 13px; color: #92400e; margin-bottom: 12px; background: #fef3c7; padding: 4px 12px; border-radius: 20px; display: inline-block; }
    .items-title { font-weight: 600; color: #92400e; margin-bottom: 8px; font-size: 14px; text-transform: uppercase; letter-spacing: 0.05em; }
    .item { padding: 8px 0; border-bottom: 1px solid #fef3c7; color: #44403c; font-size: 15px; }
    .item:last-child { border-bottom: none; }
    .no-items { color: #a8a29e; font-style: italic; font-size: 14px; }
  </style>
</head>
<body>
  <div class="info">
    <h1>☀️ Daily: ${e(session.name || 'Sin nombre')}</h1>
    <p><strong>Fecha:</strong> ${e(new Date(session.createdAt).toLocaleString('es-ES'))}</p>
    <p><strong>Leader:</strong> ${e(session.leaderName)}</p>
    <p><strong>Duración configurada:</strong> ${Number(session.duration)} min — ${formatTime(slotSec)} por slot</p>
    <p><strong>Participantes:</strong> ${session.participants.map(p => e(p.name)).join(', ')}</p>
  </div>
  ${session.readyOrder.map((p, i) => `
    <div class="user-card">
      <div class="user-name">
        <span class="order-badge">${i + 1}</span>
        ${e(p.name)}
      </div>
      <div class="user-time">⏱️ Tiempo asignado: ${formatTime(slotSec)}</div>
      <div class="items-title">Puntos del daily</div>
      ${p.items && p.items.length > 0
        ? p.items.map(item => `<div class="item">• ${e(item)}</div>`).join('')
        : '<div class="no-items">Sin puntos registrados</div>'
      }
    </div>
  `).join('')}
</body>
</html>`;
}

function getSessionSnapshot(session, isLeader) {
  return {
    id: session.id,
    name: session.name,
    duration: session.duration,
    leaderParticipates: session.leaderParticipates,
    phase: session.phase,
    slotSeconds: session.slotSeconds,
    participants: session.participants,
    readyOrder: session.readyOrder,
    currentStatusIndex: session.currentStatusIndex,
    timer: { active: session.timer.active, remaining: session.timer.remaining },
    myRole: isLeader ? 'leader' : 'member',
  };
}

export function registerDailyNamespace(io) {
  const daily = io.of('/daily');

  daily.on('connection', (socket) => {
    guardSocket(socket, 'daily');
    console.log(`[daily] connect     ${socket.id}`);

    const makeOnFinish = (sessionId, phase) => () => {
      const s = sessions.get(sessionId);
      if (!s) return;
      if (phase === 'prep') {
        daily.to(sessionId).emit('prep-timer-finished');
      } else if (phase === 'status') {
        const currentUser = s.readyOrder[s.currentStatusIndex];
        daily.to(sessionId).emit('status-timer-finished', { userId: currentUser?.id });
      }
    };

    socket.on('check-session', (payload, callback) => {
      if (typeof callback !== 'function') return;
      const { sessionId } = asObject(payload);
      if (!lookupLimiter(clientIp(socket))) return callback({ exists: false, rateLimited: true });
      callback({ exists: isValidRoomCode(sessionId) && sessions.has(sessionId) });
    });

    socket.on('join-session', (payload) => {
      const { sessionId, isLeader, leaderToken } = asObject(payload);
      const userName = cleanText(asObject(payload).userName, LIMITS.nameLength) || 'Anónimo';
      const sessionName = cleanText(asObject(payload).sessionName, LIMITS.titleLength);

      if (!isValidRoomCode(sessionId)) {
        socket.emit('session-error', { message: 'Código de sala inválido' });
        return;
      }

      const ip = clientIp(socket);
      let session = sessions.get(sessionId);

      if (!session) {
        if (!isLeader || !isValidLeaderToken(leaderToken)) {
          lookupLimiter(ip);
          socket.emit('session-error', { message: 'Sala no encontrada o inactiva' });
          return;
        }
        if (sessions.size >= LIMITS.maxRoomsPerApp || !createLimiter(ip)) {
          socket.emit('session-error', { message: 'No se pueden crear más salas por ahora. Probá en unos minutos.' });
          return;
        }
        session = {
          id: sessionId,
          name: sessionName,
          createdAt: Date.now(),
          leaderId: socket.id,
          leaderToken,
          leaderName: userName,
          participants: [],
          duration: 15,
          leaderParticipates: true,
          phase: 'lobby',
          slotSeconds: 0,
          readyOrder: [],
          currentStatusIndex: -1,
          timer: { active: false, remaining: 0, intervalId: null },
          isActive: true,
        };
        sessions.set(sessionId, session);
        console.log(`[daily] create     sesión ${sessionId} "${sessionName}" por ${userName}`);
      }

      const alreadyIn = session.participants.some(p => p.id === socket.id);
      if (!alreadyIn && session.participants.length >= LIMITS.maxParticipants) {
        socket.emit('session-error', { message: 'La sala está llena' });
        return;
      }

      // El rol de líder lo da el token secreto, no el nombre.
      if (isValidLeaderToken(leaderToken) && leaderToken === session.leaderToken) {
        session.leaderId = socket.id;
        session.leaderName = userName;
      }
      const resolvedIsLeader = session.leaderId === socket.id;

      socket.join(sessionId);
      session.participants = session.participants.filter(p => p.id !== socket.id);
      session.participants.push({
        id: socket.id,
        name: userName,
        isLeader: resolvedIsLeader,
        items: [],
        readyAt: null,
      });

      socket.data.sessionId = sessionId;
      socket.data.userName = userName;
      socket.data.isLeader = resolvedIsLeader;

      const role = resolvedIsLeader ? 'leader' : 'member';
      console.log(`[daily] join       ${userName} → sesión ${sessionId} (${role}, ${session.participants.length} en sesión)`);

      socket.emit('session-state', getSessionSnapshot(session, resolvedIsLeader));
      socket.to(sessionId).emit('participant-joined', { id: socket.id, name: userName, isLeader: resolvedIsLeader });
      daily.to(sessionId).emit('participants-updated', session.participants);
    });

    socket.on('set-leader-participates', (payload) => {
      const { sessionId, participates } = asObject(payload);
      const session = sessions.get(sessionId);
      if (session && session.leaderId === socket.id && session.phase === 'lobby') {
        session.leaderParticipates = !!participates;
        daily.to(sessionId).emit('leader-participates-updated', session.leaderParticipates);
      }
    });

    socket.on('set-daily-duration', (payload) => {
      const { sessionId, duration } = asObject(payload);
      const session = sessions.get(sessionId);
      if (session && session.leaderId === socket.id && session.phase === 'lobby') {
        session.duration = Math.max(1, Math.min(120, parseInt(duration) || 15));
        daily.to(sessionId).emit('duration-updated', session.duration);
      }
    });

    socket.on('start-daily-prep', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!session || session.leaderId !== socket.id || session.phase !== 'lobby') return;

      const numStatus = session.leaderParticipates
        ? session.participants.length
        : Math.max(1, session.participants.length - 1);
      const slotSec = computeSlotSeconds(session.duration, numStatus);
      session.slotSeconds = slotSec;
      session.phase = 'prep';
      session.timer.remaining = slotSec;

      daily.to(sessionId).emit('prep-started', { slotSeconds: slotSec, remaining: slotSec });
      startSessionTimer(session, daily, sessionId, makeOnFinish(sessionId, 'prep'));
    });

    socket.on('user-ready', (payload) => {
      const { sessionId, items } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!session || session.phase !== 'prep') return;

      const participant = session.participants.find(p => p.id === socket.id);
      if (!participant || participant.readyAt) return;

      participant.items = Array.isArray(items)
        ? items.map(i => cleanText(i, LIMITS.textLength)).filter(Boolean).slice(0, LIMITS.maxItemsPerUser)
        : [];
      participant.readyAt = Date.now();

      const readyIndex = session.readyOrder.push({ id: socket.id, name: participant.name, items: participant.items }) - 1;

      daily.to(sessionId).emit('user-ready-update', {
        participantId: socket.id,
        name: participant.name,
        readyIndex,
        readyOrder: session.readyOrder,
      });

      const allReady = session.participants.every(p => p.readyAt !== null);
      if (allReady) daily.to(sessionId).emit('all-ready');
    });

    socket.on('pause-timer', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!session || session.leaderId !== socket.id) return;
      clearSessionTimer(session);
      daily.to(sessionId).emit('timer-paused', session.timer.remaining);
    });

    socket.on('resume-timer', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!session || session.leaderId !== socket.id || session.timer.active) return;
      startSessionTimer(session, daily, sessionId, makeOnFinish(sessionId, session.phase));
    });

    socket.on('modify-timer', (payload) => {
      const { sessionId, newSeconds } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!session || session.leaderId !== socket.id) return;

      const wasActive = session.timer.active;
      clearSessionTimer(session);
      session.timer.remaining = Math.min(7200, Math.max(0, parseInt(newSeconds) || 0));
      daily.to(sessionId).emit('timer-modified', session.timer.remaining);

      if (wasActive) {
        startSessionTimer(session, daily, sessionId, makeOnFinish(sessionId, session.phase));
      }
    });

    socket.on('reset-timer', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!session || session.leaderId !== socket.id) return;
      clearSessionTimer(session);
      session.timer.remaining = session.slotSeconds;
      daily.to(sessionId).emit('timer-reset', session.slotSeconds);
    });

    socket.on('start-status-phase', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!session || session.leaderId !== socket.id || session.phase !== 'prep') return;

      // If leader is excluded, remove them from readyOrder if they clicked ready
      if (!session.leaderParticipates) {
        session.readyOrder = session.readyOrder.filter(r => r.id !== session.leaderId);
      }

      // Add unready participants at the end in join order (respecting leader exclusion)
      const readyIds = new Set(session.readyOrder.map(r => r.id));
      session.participants.forEach(p => {
        if (readyIds.has(p.id)) return;
        if (!session.leaderParticipates && p.id === session.leaderId) return;
        session.readyOrder.push({ id: p.id, name: p.name, items: p.items || [] });
      });

      clearSessionTimer(session);
      session.phase = 'status';
      session.currentStatusIndex = 0;
      session.timer.remaining = session.slotSeconds;

      daily.to(sessionId).emit('status-phase-started', {
        readyOrder: session.readyOrder,
        slotSeconds: session.slotSeconds,
      });
    });

    socket.on('start-user-timer', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!session || session.leaderId !== socket.id || session.phase !== 'status') return;

      const currentUser = session.readyOrder[session.currentStatusIndex];
      if (!currentUser) return;

      session.timer.remaining = session.slotSeconds;

      daily.to(sessionId).emit('user-timer-started', {
        userId: currentUser.id,
        userName: currentUser.name,
        index: session.currentStatusIndex,
        remaining: session.slotSeconds,
      });

      startSessionTimer(session, daily, sessionId, makeOnFinish(sessionId, 'status'));
    });

    socket.on('user-done', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!session || session.phase !== 'status') return;

      const currentUser = session.readyOrder[session.currentStatusIndex];
      if (!currentUser || currentUser.id !== socket.id) return;

      clearSessionTimer(session);
      daily.to(sessionId).emit('status-timer-finished', { userId: socket.id });
    });

    socket.on('next-user', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!session || session.leaderId !== socket.id || session.phase !== 'status') return;

      clearSessionTimer(session);
      session.currentStatusIndex++;
      session.timer.remaining = session.slotSeconds;

      if (session.currentStatusIndex >= session.readyOrder.length) {
        session.phase = 'ended';
        console.log(`[daily] end        sesión ${sessionId} "${session.name || ''}" completada (todos hablaron)`);
        const htmlExport = generateHTMLExport(session);
        daily.to(session.leaderId).emit('daily-ended', { htmlExport });
        daily.to(sessionId).emit('daily-ended-notification');
        setTimeout(() => sessions.delete(sessionId), 5000);
      } else {
        daily.to(sessionId).emit('next-user-ready', {
          index: session.currentStatusIndex,
          userId: session.readyOrder[session.currentStatusIndex].id,
          userName: session.readyOrder[session.currentStatusIndex].name,
          remaining: session.slotSeconds,
        });
      }
    });

    socket.on('end-daily', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!session || session.leaderId !== socket.id) return;

      clearSessionTimer(session);
      session.phase = 'ended';
      console.log(`[daily] end        sesión ${sessionId} "${session.name || ''}" terminada por ${socket.data.userName || session.leaderName} (${session.participants.length} participantes)`);
      const htmlExport = generateHTMLExport(session);
      daily.to(socket.id).emit('daily-ended', { htmlExport });
      daily.to(sessionId).emit('daily-ended-notification');
      setTimeout(() => sessions.delete(sessionId), 5000);
    });

    socket.on('leave-session', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (session) {
        const wasLeader = session.leaderId === socket.id;
        const before = session.participants.length;
        session.participants = session.participants.filter(p => p.id !== socket.id);
        if (session.participants.length < before) {
          if (wasLeader) session.leaderId = null;
          socket.leave(sessionId);
          socket.data.sessionId = null;
          socket.data.isLeader = false;
          daily.to(sessionId).emit('participants-updated', session.participants);
        }
      }
    });

    socket.on('disconnect', () => {
      const name = socket.data.userName || socket.id;
      if (socket.data.sessionId) {
        const session = sessions.get(socket.data.sessionId);
        if (session) {
          session.participants = session.participants.filter(p => p.id !== socket.id);
          console.log(`[daily] disconnect  ${name} ← sesión ${socket.data.sessionId} (${session.participants.length} en sesión)`);
          daily.to(socket.data.sessionId).emit('participants-updated', session.participants);
        } else {
          console.log(`[daily] disconnect  ${name} (sesión ya no existe)`);
        }
      } else {
        console.log(`[daily] disconnect  ${name} (sin sesión)`);
      }
    });
  });

  console.log('[daily] namespace registered at /daily');
}
