// server/namespaces/plan.js
// All Socket.io logic for 1Plan (Planning Poker), mounted on the /plan namespace

import {
  LIMITS, asObject, cleanText, clientIp, createLimiter, guardSocket, isValidLeaderToken, isValidRoomCode, lookupLimiter
} from '../security.js';

// Standard Fibonacci-like Planning Poker deck
const DECK_STANDARD = ['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '89', '?', '☕'];
const DECK_TSHIRT = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '?'];
const DECK_POWERS = ['1', '2', '4', '8', '16', '32', '64', '?'];

const DECKS = {
  fibonacci: DECK_STANDARD,
  tshirt: DECK_TSHIRT,
  powers: DECK_POWERS
};

const sessions = new Map();

// Clean up stale sessions every hour
setInterval(() => {
  const now = Date.now();
  const SIX_HOURS = 6 * 60 * 60 * 1000;
  sessions.forEach((session, sessionId) => {
    if (now - session.createdAt > SIX_HOURS) {
      console.log(`[plan] expire     sesión ${sessionId} "${session.name || ''}" eliminada (6h sin actividad)`);
      sessions.delete(sessionId);
    }
  });
}, 60 * 60 * 1000);

// Lo que ven los clientes: sin el token del líder y sin los votos de los demás hasta revelar.
function publicSession(session, socketId) {
  const { leaderToken, votes, ...rest } = session;
  return {
    ...rest,
    votes: session.revealed ? votes : {},
    myVote: votes[socketId] || null,
  };
}

export function registerPlanNamespace(io) {
  const plan = io.of('/plan');

  plan.on('connection', (socket) => {
    guardSocket(socket, 'plan');
    console.log(`[plan] connect     ${socket.id}`);

    const isMember = (session) => !!session && session.participants.some(p => p.id === socket.id);
    const isLeaderOf = (session) => !!session && session.leaderId === socket.id;

    socket.on('check-session', (payload, callback) => {
      if (typeof callback !== 'function') return;
      const { sessionId } = asObject(payload);
      if (!lookupLimiter(clientIp(socket))) return callback({ exists: false, rateLimited: true });
      callback({ exists: isValidRoomCode(sessionId) && sessions.has(sessionId) });
    });

    socket.on('join-session', (payload) => {
      const { sessionId, isLeader, leaderToken, deckType } = asObject(payload);
      const userName = cleanText(asObject(payload).userName, LIMITS.nameLength) || 'Anónimo';
      const sessionName = cleanText(asObject(payload).sessionName, LIMITS.titleLength);

      if (!isValidRoomCode(sessionId)) {
        socket.emit('session-error', { message: 'Código de sesión inválido' });
        return;
      }

      const ip = clientIp(socket);
      let session = sessions.get(sessionId);

      if (!session) {
        if (!isLeader || !isValidLeaderToken(leaderToken)) {
          lookupLimiter(ip);
          socket.emit('session-error', { message: 'Sesión no encontrada' });
          return;
        }
        if (sessions.size >= LIMITS.maxRoomsPerApp || !createLimiter(ip)) {
          socket.emit('session-error', { message: 'No se pueden crear más sesiones por ahora. Probá en unos minutos.' });
          return;
        }
        const deckKey = DECKS[deckType] ? deckType : 'fibonacci';
        session = {
          id: sessionId,
          name: sessionName,
          createdAt: Date.now(),
          leaderId: socket.id,
          leaderToken,
          leaderName: userName,
          participants: [],
          deck: DECKS[deckKey],
          deckType: deckKey,
          currentStory: '',
          votes: {},        // { socketId: card }
          revealed: false,
          history: []       // Past voting rounds
        };
        sessions.set(sessionId, session);
        console.log(`[plan] create     sesión ${sessionId} "${sessionName}" por ${userName} [${deckKey}]`);
      }

      if (!isMember(session) && session.participants.length >= LIMITS.maxParticipants) {
        socket.emit('session-error', { message: 'La sesión está llena' });
        return;
      }

      // El rol de líder lo da el token secreto, no el nombre.
      if (isValidLeaderToken(leaderToken) && leaderToken === session.leaderToken) {
        session.leaderId = socket.id;
        session.leaderName = userName;
      }
      const amLeader = session.leaderId === socket.id;

      socket.join(sessionId);
      session.participants = session.participants.filter(p => p.id !== socket.id);
      session.participants.push({
        id: socket.id,
        name: userName,
        isLeader: amLeader,
        hasVoted: !!session.votes[socket.id]
      });

      socket.data.sessionId = sessionId;
      socket.data.userName = userName;
      socket.data.isLeader = amLeader;

      console.log(`[plan] join       ${userName} → sesión ${sessionId} (${amLeader ? 'leader' : 'member'}, ${session.participants.length} en sesión)`);

      socket.emit('session-state', { ...publicSession(session, socket.id), myRole: amLeader ? 'leader' : 'member' });
      plan.to(sessionId).emit('participants-updated', session.participants);
    });

    socket.on('set-story', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (isLeaderOf(session)) {
        const story = cleanText(asObject(payload).story, LIMITS.textLength);
        session.currentStory = story;
        session.votes = {};
        session.revealed = false;
        session.participants = session.participants.map(p => ({ ...p, hasVoted: false }));
        plan.to(sessionId).emit('story-updated', { story, votes: {}, revealed: false });
        plan.to(sessionId).emit('participants-updated', session.participants);
      }
    });

    socket.on('cast-vote', (payload) => {
      const { sessionId, card } = asObject(payload);
      const session = sessions.get(sessionId);
      if (!isMember(session) || session.revealed) return;
      if (card !== null && !session.deck.includes(card)) return;

      if (card === null) delete session.votes[socket.id];
      else session.votes[socket.id] = card;
      session.participants = session.participants.map(p =>
        p.id === socket.id ? { ...p, hasVoted: card !== null } : p
      );
      plan.to(sessionId).emit('vote-cast', { participantId: socket.id });
      plan.to(sessionId).emit('participants-updated', session.participants);

      // Auto-reveal when everyone has voted
      const allVoted = session.participants.every(p => session.votes[p.id]);
      if (allVoted) {
        session.revealed = true;
        plan.to(sessionId).emit('votes-revealed', { votes: session.votes });
      }
    });

    socket.on('reveal-votes', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (isLeaderOf(session)) {
        session.revealed = true;
        plan.to(sessionId).emit('votes-revealed', { votes: session.votes });
      }
    });

    socket.on('reset-vote', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (isLeaderOf(session)) {
        // Save round to history before resetting, then broadcast it
        let savedRound = null;
        if (session.currentStory && Object.keys(session.votes).length > 0) {
          savedRound = {
            story: session.currentStory,
            votes: { ...session.votes },
            participants: session.participants.map(p => ({ id: p.id, name: p.name })),
            timestamp: Date.now()
          };
          session.history.push(savedRound);
          if (session.history.length > 200) session.history.shift();
        }
        session.votes = {};
        session.revealed = false;
        session.participants = session.participants.map(p => ({ ...p, hasVoted: false }));
        // Include the saved round so clients can append it to their local history
        plan.to(sessionId).emit('vote-reset', { savedRound });
        plan.to(sessionId).emit('participants-updated', session.participants);
      }
    });

    socket.on('change-deck', (payload) => {
      const { sessionId, deckType } = asObject(payload);
      const session = sessions.get(sessionId);
      if (isLeaderOf(session) && DECKS[deckType]) {
        session.deckType = deckType;
        session.deck = DECKS[deckType];
        session.votes = {};
        session.revealed = false;
        session.participants = session.participants.map(p => ({ ...p, hasVoted: false }));
        plan.to(sessionId).emit('deck-changed', { deckType, deck: session.deck });
        plan.to(sessionId).emit('participants-updated', session.participants);
      }
    });

    socket.on('leave-session', (payload) => {
      const { sessionId } = asObject(payload);
      const session = sessions.get(sessionId);
      if (session) {
        const wasLeader = session.leaderId === socket.id;
        const before = session.participants.length;
        session.participants = session.participants.filter(p => p.id !== socket.id);
        delete session.votes[socket.id];
        if (session.participants.length < before) {
          if (wasLeader) session.leaderId = null;
          socket.leave(sessionId);
          socket.data.sessionId = null;
          socket.data.isLeader = false;
          plan.to(sessionId).emit('participants-updated', session.participants);
        }
      }
    });

    socket.on('disconnect', () => {
      const name = socket.data.userName || socket.id;
      if (socket.data.sessionId) {
        const session = sessions.get(socket.data.sessionId);
        if (session) {
          if (session.leaderId === socket.id) session.leaderId = null;
          session.participants = session.participants.filter(p => p.id !== socket.id);
          console.log(`[plan] disconnect  ${name} ← sesión ${socket.data.sessionId} (${session.participants.length} en sesión)`);
          plan.to(socket.data.sessionId).emit('participants-updated', session.participants);
        } else {
          console.log(`[plan] disconnect  ${name} (sesión ya no existe)`);
        }
      } else {
        console.log(`[plan] disconnect  ${name} (sin sesión)`);
      }
    });
  });

  console.log('[plan] namespace registered at /plan');
}
