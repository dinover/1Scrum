import { getLeaderToken } from '../../../shared/roomCode';
import { useState, useEffect, useRef } from 'react';
import Toast from '../../../shared/components/Toast';
import ConfirmModal from '../../../shared/components/ConfirmModal';

function PlanRoom({ socket, userName, sessionId, sessionName, isLeader: initialIsLeader, onLeave, darkMode, toggleDarkMode }) {
  const [participants, setParticipants] = useState([]);
  const [deck, setDeck] = useState([]);
  const [deckType, setDeckType] = useState('fibonacci');
  const [currentStory, setCurrentStory] = useState('');
  const [votes, setVotes] = useState({});
  const [revealed, setRevealed] = useState(false);
  const [myVote, setMyVote] = useState(null);
  const [actualSessionName, setActualSessionName] = useState(sessionName || '');
  const [isLeader, setIsLeader] = useState(initialIsLeader);
  const [hasJoined, setHasJoined] = useState(false);
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState('success');
  const [storyInput, setStoryInput] = useState('');
  const [isEditingStory, setIsEditingStory] = useState(false);
  const [shareLink, setShareLink] = useState('');
  const [logoRotating, setLogoRotating] = useState(false);

  // Join session once
  useEffect(() => {
    if (hasJoined) return;
    const link = `${window.location.origin}/plan?session=${sessionId}`;
    setShareLink(link);

    const join = () => {
      const deckType = localStorage.getItem('1scrum_plan_pendingDeck') || 'fibonacci';
      socket.emit('join-session', { sessionId, userName, isLeader, leaderToken: getLeaderToken('plan', sessionId), sessionName: sessionName || '', deckType });
      localStorage.removeItem('1scrum_plan_pendingDeck');
      setHasJoined(true);
    };

    if (socket.connected) join();
    else { socket.once('connect', join); socket.connect(); }

    return () => socket.off('connect');
  }, [sessionId, userName, sessionName, socket, hasJoined]);

  // El servidor rechazó la entrada (sesión inexistente, llena o sin lugar para crear otra)
  useEffect(() => {
    const onError = ({ message }) => {
      setToastMessage(`No se pudo entrar a la sesión: ${message}`);
      setToastType('error');
      setShowToast(true);
      setTimeout(onLeave, 2500);
    };
    socket.on('session-error', onError);
    return () => socket.off('session-error', onError);
  }, [socket, onLeave]);

  // Session state
  useEffect(() => {
    const handleState = (state) => {
      setParticipants(state.participants || []);
      setDeck(state.deck || []);
      setDeckType(state.deckType || 'fibonacci');
      setCurrentStory(state.currentStory || '');
      setStoryInput(state.currentStory || '');
      setVotes(state.votes || {});
      setRevealed(state.revealed || false);
      setMyVote(state.myVote || null);
      if (state.history) setHistory(state.history);
      if (state.name) setActualSessionName(state.name);
      if (state.myRole) setIsLeader(state.myRole === 'leader');
    };
    socket.on('session-state', handleState);
    return () => socket.off('session-state', handleState);
  }, [socket]);

  // Realtime events
  useEffect(() => {
    const onParticipants = (p) => setParticipants(p);

    const onStoryUpdated = ({ story }) => {
      setCurrentStory(story);
      setStoryInput(story);
      setVotes({});
      setRevealed(false);
      setMyVote(null);
    };

    const onVoteCast = ({ participantId }) => {
      // Only reveals who voted, not the value
      setParticipants(prev => prev.map(p => p.id === participantId ? { ...p, hasVoted: true } : p));
    };

    const onVotesRevealed = ({ votes: newVotes }) => {
      setVotes(newVotes);
      setRevealed(true);
    };

    const onVoteReset = ({ savedRound } = {}) => {
      // Append the completed round to local history if the backend sent it
      if (savedRound) {
        setHistory(prev => [savedRound, ...prev]);
      }
      setVotes({});
      setRevealed(false);
      setMyVote(null);
      setParticipants(prev => prev.map(p => ({ ...p, hasVoted: false })));
      setToastMessage('Nueva ronda — ¡a votar!');
      setToastType('success');
      setShowToast(true);
    };

    const onDeckChanged = ({ deckType, deck }) => {
      setDeckType(deckType);
      setDeck(deck);
      setVotes({});
      setRevealed(false);
      setMyVote(null);
      setToastMessage(`Mazo cambiado a ${deckType}`);
      setToastType('success');
      setShowToast(true);
    };

    socket.on('participants-updated', onParticipants);
    socket.on('story-updated', onStoryUpdated);
    socket.on('vote-cast', onVoteCast);
    socket.on('votes-revealed', onVotesRevealed);
    socket.on('vote-reset', onVoteReset);
    socket.on('deck-changed', onDeckChanged);

    return () => {
      socket.off('participants-updated', onParticipants);
      socket.off('story-updated', onStoryUpdated);
      socket.off('vote-cast', onVoteCast);
      socket.off('votes-revealed', onVotesRevealed);
      socket.off('vote-reset', onVoteReset);
      socket.off('deck-changed', onDeckChanged);
    };
  }, [socket]);

  const handleSetStory = (e) => {
    e.preventDefault();
    if (storyInput.trim()) {
      socket.emit('set-story', { sessionId, story: storyInput.trim() });
      setIsEditingStory(false);
    }
  };

  const handleVote = (card) => {
    if (revealed) return;
    const newVote = myVote === card ? null : card;
    setMyVote(newVote);
    socket.emit('cast-vote', { sessionId, card: newVote });
  };

  const handleReveal = () => socket.emit('reveal-votes', { sessionId });
  const handleReset = () => socket.emit('reset-vote', { sessionId });
  // Reset votes AND immediately open the story editor for the next story
  const handleNewStory = () => {
    socket.emit('reset-vote', { sessionId });
    setIsEditingStory(true);
    setStoryInput('');
  };
  const handleChangeDeck = (dt) => socket.emit('change-deck', { sessionId, deckType: dt });

  const copyShareLink = () => {
    navigator.clipboard.writeText(shareLink);
    setToastMessage('¡Link copiado!');
    setToastType('success');
    setShowToast(true);
  };

  // Compute stats from revealed votes
  const voteValues = Object.values(votes).filter(v => v !== null && v !== undefined && !['?', '☕'].includes(v));
  const numericVotes = voteValues.map(v => parseFloat(v)).filter(v => !isNaN(v));
  const avg = numericVotes.length ? (numericVotes.reduce((a, b) => a + b, 0) / numericVotes.length).toFixed(1) : null;
  const minVote = numericVotes.length ? Math.min(...numericVotes) : null;
  const maxVote = numericVotes.length ? Math.max(...numericVotes) : null;
  const hasConsensus = revealed && Object.values(votes).length > 0 && new Set(Object.values(votes)).size === 1;

  const DECK_LABELS = { fibonacci: 'Fibonacci', tshirt: 'T-Shirt', powers: 'Potencias de 2' };

  const handleLogoClick = () => {
    setLogoRotating(true);
    toggleDarkMode();
    setTimeout(() => setLogoRotating(false), 600);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800">

      {/* ── Unified header ── */}
      <header className="bg-white/95 dark:bg-gray-800/95 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-40 backdrop-blur-sm shadow-soft">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          {/* Row 1 — logo · session info · primary actions */}
          <div className="flex items-center justify-between gap-4 py-3">

            {/* Left: logo + session info */}
            <div className="flex items-center gap-3 min-w-0">
              <button onClick={handleLogoClick} title="Alternar modo oscuro"
                className="flex-shrink-0 transition-transform duration-300 hover:scale-105 active:scale-95 select-none">
                <img src={ darkMode ? "/1PlanInverted.png" : '/1Plan.png'} alt="1Plan"
                  className={`h-9 w-auto logo-glow-teal ${logoRotating ? 'animate-spin-once' : ''}`} />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {actualSessionName && (
                    <span className="text-sm font-semibold text-gray-800 dark:text-gray-100 truncate">{actualSessionName}</span>
                  )}
                  {isLeader && (
                    <span className="flex-shrink-0 px-2 py-0.5 bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300 rounded-full text-xs font-semibold">
                      👑 Leader
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-xs text-gray-400 dark:text-gray-500">Sesión</span>
                  <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/30 px-1.5 py-0.5 rounded">
                    {sessionId}
                  </span>
                  <span className="text-xs text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded">
                    {DECK_LABELS[deckType] || deckType}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: share · history · participants count · leave */}
            <div className="flex items-center gap-2 flex-shrink-0">
              <button onClick={copyShareLink}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-semibold transition-colors duration-200 shadow-soft">
                📋 <span className="hidden sm:inline">Compartir</span>
              </button>
              <button onClick={() => setShowHistory(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold transition-colors duration-200">
                📜 <span className="hidden sm:inline">Historial</span>
                {history.length > 0 && (
                  <span className="bg-teal-500 text-white text-xs rounded-full w-4 h-4 flex items-center justify-center font-bold">
                    {history.length}
                  </span>
                )}
              </button>
              <span className="flex items-center gap-1 px-3 py-1.5 bg-gray-100 dark:bg-gray-700 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300">
                👥 {participants.length}
              </span>
              <button onClick={() => setShowLeaveConfirm(true)}
                className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold transition-colors duration-200">
                Salir
              </button>
            </div>
          </div>

          {/* Row 2 — participants · toolbar (deck selector for leader) */}
          <div className="flex items-center justify-between gap-3 py-2 border-t border-gray-100 dark:border-gray-700/60 flex-wrap">

            {/* Participants with vote status dots */}
            <div className="flex flex-wrap gap-1.5">
              {participants.map(p => (
                <span key={p.id}
                  className={`px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 ${
                    p.isLeader
                      ? 'bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-700'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-600'
                  }`}>
                  {p.name}{p.isLeader && ' 👑'}
                  {!revealed && (
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${p.hasVoted ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-500'}`}
                      title={p.hasVoted ? 'Votó' : 'Sin votar'} />
                  )}
                </span>
              ))}
              {participants.length === 0 && (
                <span className="text-xs text-gray-400 dark:text-gray-500 italic">Conectando...</span>
              )}
            </div>

            {/* Toolbar: deck selector (leader only) */}
            {isLeader && (
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <span className="text-xs text-gray-400 dark:text-gray-500 mr-1">Mazo:</span>
                {[
                  { id: 'fibonacci', label: '🔢 Fib' },
                  { id: 'tshirt',    label: '👕 T-Shirt' },
                  { id: 'powers',    label: '⚡ 2ⁿ' },
                ].map(opt => (
                  <button key={opt.id} onClick={() => handleChangeDeck(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all duration-200 border ${
                      deckType === opt.id
                        ? 'bg-teal-50 dark:bg-teal-900/30 border-teal-400 text-teal-700 dark:text-teal-300'
                        : 'bg-gray-100 dark:bg-gray-700 border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-teal-300 dark:hover:border-teal-700'
                    }`}>
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">

        {/* Story panel */}
        <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-medium p-6 border border-gray-100 dark:border-gray-700">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">📋 User Story</h2>
            {isLeader && !isEditingStory && (
              <button onClick={() => setIsEditingStory(true)} className="px-4 py-2 bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 rounded-xl text-sm font-semibold hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-all duration-200 border border-teal-200 dark:border-teal-800">
                {currentStory ? '✏️ Editar' : '+ Nueva historia'}
              </button>
            )}
          </div>

          {isLeader && isEditingStory ? (
            <form onSubmit={handleSetStory} className="flex gap-3">
              <input
                type="text"
                value={storyInput}
                onChange={(e) => setStoryInput(e.target.value)}
                className="flex-1 px-4 py-3 border-2 border-gray-200 dark:border-gray-600 rounded-2xl focus:ring-2 focus:ring-teal-500 focus:border-teal-500 text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700 placeholder-gray-400 transition-all duration-200"
                placeholder="Descripción de la historia a estimar..."
                autoFocus
              />
              <button type="submit" className="px-6 py-3 bg-gradient-to-r from-teal-600 to-cyan-600 text-white rounded-2xl font-semibold hover:from-teal-500 hover:to-cyan-500 transition-all duration-200 shadow-medium">
                Listo
              </button>
              <button type="button" onClick={() => setIsEditingStory(false)} className="px-4 py-3 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-2xl font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200">
                ✕
              </button>
            </form>
          ) : currentStory ? (
            <p className="text-gray-700 dark:text-gray-200 text-lg leading-relaxed font-medium select-text">{currentStory}</p>
          ) : (
            <p className="text-gray-400 dark:text-gray-500 italic">
              {isLeader ? 'Presioná "+ Nueva historia" para comenzar la ronda.' : 'Esperando que el Leader ingrese una historia...'}
            </p>
          )}
        </div>

        {/* Voting cards */}
        {currentStory && !revealed && (
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-medium p-6 border border-gray-100 dark:border-gray-700">
            <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100 mb-4">🃏 Tu estimación</h2>
            <div className="flex flex-wrap gap-3 justify-center">
              {deck.map((card) => (
                <button
                  key={card}
                  onClick={() => handleVote(card)}
                  className={`
                    w-16 h-24 rounded-2xl text-xl font-bold transition-all duration-200 shadow-soft border-2
                    flex items-center justify-center
                    ${myVote === card
                      ? 'bg-gradient-to-br from-teal-500 to-cyan-600 text-white border-teal-400 shadow-large scale-110 -translate-y-2'
                      : 'bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 border-gray-200 dark:border-gray-600 hover:border-teal-400 dark:hover:border-teal-500 hover:shadow-medium hover:-translate-y-1'
                    }
                  `}
                >
                  {card}
                </button>
              ))}
            </div>

            {myVote && (
              <p className="text-center mt-4 text-sm text-teal-600 dark:text-teal-400 font-semibold">
                Votaste: <span className="font-bold">{myVote}</span> — podés cambiar tu voto
              </p>
            )}

            {/* Leader controls during voting */}
            {isLeader && (
              <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-700 flex gap-3 justify-center">
                <button onClick={handleReveal} className="px-6 py-3 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-2xl font-semibold hover:from-amber-400 hover:to-orange-400 transition-all duration-200 shadow-medium">
                  👁️ Revelar votos
                </button>
                <button onClick={handleReset} className="px-6 py-3 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-2xl font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200">
                  🔄 Reiniciar
                </button>
              </div>
            )}
          </div>
        )}

        {/* Waiting state for non-leaders when no story */}
        {!currentStory && !isLeader && (
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-medium p-12 border border-gray-100 dark:border-gray-700 text-center">
            <div className="text-5xl mb-4">⏳</div>
            <p className="text-gray-500 dark:text-gray-400 text-lg">Esperando que el Leader ingrese la historia a estimar...</p>
          </div>
        )}

        {/* Results panel */}
        {revealed && (
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-medium p-6 border border-gray-100 dark:border-gray-700">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">
                {hasConsensus ? '🎉 ¡Consenso!' : '📊 Resultados'}
              </h2>
              {isLeader && (
                <div className="flex gap-2">
                  <button
                    onClick={handleReset}
                    className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-2xl font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200 text-sm"
                    title="Misma historia, nueva votación"
                  >
                    🔄 Nueva ronda
                  </button>
                  <button
                    onClick={handleNewStory}
                    className="px-4 py-2 bg-gradient-to-r from-teal-600 to-cyan-600 text-white rounded-2xl font-semibold hover:from-teal-500 hover:to-cyan-500 transition-all duration-200 shadow-soft text-sm"
                    title="Guardar esta ronda y estimar una nueva historia"
                  >
                    📋 Nueva historia
                  </button>
                </div>
              )}
            </div>

            {/* Stats */}
            {numericVotes.length > 0 && (
              <div className="grid grid-cols-3 gap-4 mb-6">
                {[
                  { label: 'Promedio', value: avg, emoji: '📊' },
                  { label: 'Mínimo', value: minVote, emoji: '⬇️' },
                  { label: 'Máximo', value: maxVote, emoji: '⬆️' },
                ].map(stat => (
                  <div key={stat.label} className="bg-gray-50 dark:bg-gray-700 rounded-2xl p-4 text-center">
                    <p className="text-2xl mb-1">{stat.emoji}</p>
                    <p className="text-2xl font-bold text-gray-800 dark:text-gray-100">{stat.value}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">{stat.label}</p>
                  </div>
                ))}
              </div>
            )}

            {/* Individual votes */}
            <div className="space-y-3">
              {participants.map(p => {
                const vote = votes[p.id];
                return (
                  <div key={p.id} className="flex items-center justify-between py-3 px-4 bg-gray-50 dark:bg-gray-700 rounded-2xl">
                    <span className="font-medium text-gray-700 dark:text-gray-200">
                      {p.name} {p.isLeader && '👑'}
                    </span>
                    <span className={`text-xl font-bold px-4 py-1.5 rounded-xl ${
                      vote
                        ? 'bg-gradient-to-r from-teal-500 to-cyan-600 text-white shadow-soft'
                        : 'bg-gray-200 dark:bg-gray-600 text-gray-500 dark:text-gray-400'
                    }`}>
                      {vote || '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

      </main>

      {/* History modal */}
      {showHistory && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-8 max-w-lg w-full max-h-[80vh] overflow-y-auto animate-scale-in">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100">📜 Historial</h2>
                <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">{history.length} {history.length === 1 ? 'ronda completada' : 'rondas completadas'}</p>
              </div>
              <button onClick={() => setShowHistory(false)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-2xl font-bold transition-colors">✕</button>
            </div>

            {history.length === 0 ? (
              <div className="text-center py-12">
                <div className="text-4xl mb-3">🃏</div>
                <p className="text-gray-400 dark:text-gray-500">No hay rondas completadas aún.</p>
                <p className="text-gray-300 dark:text-gray-600 text-sm mt-1">Las rondas aparecen aquí cuando el Leader hace "Nueva historia" o "Nueva ronda".</p>
              </div>
            ) : (
              <div className="space-y-4">
                {history.map((round, i) => {
                  const rVals = Object.values(round.votes)
                    .filter(v => v && !['?', '☕'].includes(v))
                    .map(Number)
                    .filter(v => !isNaN(v));
                  const rAvg = rVals.length
                    ? (rVals.reduce((a, b) => a + b, 0) / rVals.length).toFixed(1)
                    : null;
                  const roundNumber = history.length - i;

                  return (
                    <div key={i} className="bg-gray-50 dark:bg-gray-700/60 rounded-2xl p-5 border border-gray-100 dark:border-gray-600">
                      {/* Round header */}
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div className="flex items-start gap-2 flex-1 min-w-0">
                          <span className="text-xs font-bold text-gray-400 dark:text-gray-500 mt-0.5 flex-shrink-0">
                            #{roundNumber}
                          </span>
                          <p className="font-semibold text-gray-800 dark:text-gray-100 text-sm leading-snug">
                            {round.story}
                          </p>
                        </div>
                        {/* Average badge — prominent */}
                        {rAvg !== null ? (
                          <div className="flex-shrink-0 bg-gradient-to-br from-teal-500 to-cyan-600 text-white rounded-xl px-3 py-1.5 text-center shadow-soft">
                            <p className="text-lg font-bold leading-none">{rAvg}</p>
                            <p className="text-xs opacity-80 leading-none mt-0.5">avg</p>
                          </div>
                        ) : (
                          <div className="flex-shrink-0 bg-gray-200 dark:bg-gray-600 text-gray-500 dark:text-gray-400 rounded-xl px-3 py-1.5 text-center">
                            <p className="text-lg font-bold leading-none">—</p>
                            <p className="text-xs opacity-80 leading-none mt-0.5">avg</p>
                          </div>
                        )}
                      </div>

                      {/* Individual votes */}
                      <div className="flex flex-wrap gap-2">
                        {round.participants.map(p => (
                          <span key={p.id} className="text-xs bg-white dark:bg-gray-600 border border-gray-200 dark:border-gray-500 rounded-lg px-2.5 py-1.5 text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
                            <span className="text-gray-400 dark:text-gray-400">{p.name}</span>
                            <span className="font-bold text-gray-800 dark:text-gray-100">
                              {round.votes[p.id] || '—'}
                            </span>
                          </span>
                        ))}
                      </div>

                      <p className="text-xs text-gray-300 dark:text-gray-500 mt-2">
                        {new Date(round.timestamp).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <Toast message={toastMessage} isVisible={showToast} onClose={() => setShowToast(false)} type={toastType} />

      <ConfirmModal
        isOpen={showLeaveConfirm}
        onClose={() => setShowLeaveConfirm(false)}
        onConfirm={onLeave}
        title="Salir de la sesión"
        message="¿Seguro que querés salir? Podés volver con el mismo código."
      />
    </div>
  );
}

export default PlanRoom;
