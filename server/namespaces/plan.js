// server/namespaces/plan.js
// All Socket.io logic for 1Plan (Planning Poker), mounted on the /plan namespace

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

export function registerPlanNamespace(io) {
  const plan = io.of('/plan');

  plan.on('connection', (socket) => {
    console.log(`[plan] connect     ${socket.id}`);

    socket.on('check-session', ({ sessionId }, callback) => {
      if (callback) callback({ exists: sessions.has(sessionId) });
    });

    socket.on('join-session', ({ sessionId, userName, isLeader, sessionName, deckType = 'fibonacci' }) => {
      socket.join(sessionId);

      if (!sessions.has(sessionId) && !isLeader) {
        socket.emit('session-error', { message: 'Sesión no encontrada' });
        return;
      }

      if (isLeader && !sessions.has(sessionId)) {
        sessions.set(sessionId, {
          id: sessionId,
          name: sessionName || '',
          createdAt: Date.now(),
          leaderId: socket.id,
          leaderName: userName,
          participants: [],
          deck: DECKS[deckType] || DECK_STANDARD,
          deckType,
          currentStory: '',
          votes: {},        // { socketId: card }
          revealed: false,
          history: []       // Past voting rounds
        });
        console.log(`[plan] create     sesión ${sessionId} "${sessionName || ''}" por ${userName} [${deckType}]`);
      }

      const session = sessions.get(sessionId);
      if (!session) return;

      // Leader reconnection
      if (!session.leaderId && userName === session.leaderName) {
        session.leaderId = socket.id;
        isLeader = true;
      } else if (session.leaderId === socket.id) {
        isLeader = true;
      } else if (isLeader && session.leaderId && session.leaderId !== socket.id) {
        isLeader = false;
      }

      session.participants = session.participants.filter(p => p.id !== socket.id);
      session.participants.push({
        id: socket.id,
        name: userName,
        isLeader: isLeader && session.leaderId === socket.id,
        hasVoted: !!session.votes[socket.id]
      });

      socket.data.sessionId = sessionId;
      socket.data.userName = userName;
      socket.data.isLeader = isLeader && session.leaderId === socket.id;

      const role = socket.data.isLeader ? 'leader' : 'member';
      console.log(`[plan] join       ${userName} → sesión ${sessionId} (${role}, ${session.participants.length} en sesión)`);

      socket.emit('session-state', {
        ...session,
        myVote: session.votes[socket.id] || null,
        myRole: socket.data.isLeader ? 'leader' : 'member'
      });

      plan.to(sessionId).emit('participants-updated', session.participants);
    });

    socket.on('set-story', ({ sessionId, story }) => {
      const session = sessions.get(sessionId);
      if (session && session.leaderId === socket.id) {
        session.currentStory = story;
        session.votes = {};
        session.revealed = false;
        session.participants = session.participants.map(p => ({ ...p, hasVoted: false }));
        plan.to(sessionId).emit('story-updated', { story, votes: {}, revealed: false });
        plan.to(sessionId).emit('participants-updated', session.participants);
      }
    });

    socket.on('cast-vote', ({ sessionId, card }) => {
      const session = sessions.get(sessionId);
      if (session && !session.revealed) {
        session.votes[socket.id] = card;
        session.participants = session.participants.map(p =>
          p.id === socket.id ? { ...p, hasVoted: true } : p
        );
        plan.to(sessionId).emit('vote-cast', { participantId: socket.id });
        plan.to(sessionId).emit('participants-updated', session.participants);

        // Auto-reveal when everyone has voted
        const allVoted = session.participants.every(p => session.votes[p.id]);
        if (allVoted) {
          session.revealed = true;
          plan.to(sessionId).emit('votes-revealed', { votes: session.votes });
        }
      }
    });

    socket.on('reveal-votes', ({ sessionId }) => {
      const session = sessions.get(sessionId);
      if (session && session.leaderId === socket.id) {
        session.revealed = true;
        plan.to(sessionId).emit('votes-revealed', { votes: session.votes });
      }
    });

    socket.on('reset-vote', ({ sessionId }) => {
      const session = sessions.get(sessionId);
      if (session && session.leaderId === socket.id) {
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
        }
        session.votes = {};
        session.revealed = false;
        session.participants = session.participants.map(p => ({ ...p, hasVoted: false }));
        // Include the saved round so clients can append it to their local history
        plan.to(sessionId).emit('vote-reset', { savedRound });
        plan.to(sessionId).emit('participants-updated', session.participants);
      }
    });

    socket.on('change-deck', ({ sessionId, deckType }) => {
      const session = sessions.get(sessionId);
      if (session && session.leaderId === socket.id && DECKS[deckType]) {
        session.deckType = deckType;
        session.deck = DECKS[deckType];
        session.votes = {};
        session.revealed = false;
        session.participants = session.participants.map(p => ({ ...p, hasVoted: false }));
        plan.to(sessionId).emit('deck-changed', { deckType, deck: session.deck });
        plan.to(sessionId).emit('participants-updated', session.participants);
      }
    });

    socket.on('leave-session', ({ sessionId }) => {
      if (!sessionId) return;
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
