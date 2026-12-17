import { getLeaderToken } from '../../../shared/roomCode';
import { useState, useEffect, useRef } from 'react';
import ConfirmModal from '../../../shared/components/ConfirmModal';

const formatTime = (s) => {
  const sec = Math.max(0, Math.round(s));
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
};

function DailyRoom({ socket, userName, sessionId, sessionName: propSessionName, isLeader: propIsLeader, onLeave, darkMode, toggleDarkMode }) {
  const [sessionDisplayName, setSessionDisplayName] = useState(propSessionName || '');
  const [isLeader, setIsLeader] = useState(propIsLeader);
  const [participants, setParticipants] = useState([]);
  const [phase, setPhase] = useState('lobby');
  const [duration, setDuration] = useState(15);
  const [slotSeconds, setSlotSeconds] = useState(0);
  const [timerRemaining, setTimerRemaining] = useState(0);
  const [timerActive, setTimerActive] = useState(false);
  const [readyOrder, setReadyOrder] = useState([]);
  const [allReady, setAllReady] = useState(false);
  const [currentStatusIndex, setCurrentStatusIndex] = useState(-1);
  const [currentStatusUserId, setCurrentStatusUserId] = useState(null);
  const [leaderParticipates, setLeaderParticipates] = useState(true);
  const [userTimerRunning, setUserTimerRunning] = useState(false);
  const [myItemsText, setMyItemsText] = useState('');
  const [amIReady, setAmIReady] = useState(false);
  const [showModifyTimer, setShowModifyTimer] = useState(false);
  const [modifyTimerInput, setModifyTimerInput] = useState('');
  const [copySuccess, setCopySuccess] = useState(false);
  const [showConfirmEnd, setShowConfirmEnd] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [error, setError] = useState('');
  const modifyInputRef = useRef(null);

  // Computed
  const numParticipants = participants.length;
  const previewNumStatus = leaderParticipates ? numParticipants : Math.max(1, numParticipants - 1);
  const previewSlotSec = numParticipants > 0 ? Math.ceil((duration * 60) / (previewNumStatus + 1)) : Math.ceil((duration * 60) / 2);
  const timerPct = slotSeconds > 0 ? (timerRemaining / slotSeconds) * 100 : 100;
  const timerColor = timerPct > 50 ? 'text-green-600 dark:text-green-400' : timerPct > 25 ? 'text-amber-500 dark:text-amber-400' : 'text-red-600 dark:text-red-400';
  const barColor = timerPct > 50 ? 'bg-green-500' : timerPct > 25 ? 'bg-amber-500' : 'bg-red-500';
  const isMyTurn = phase === 'status' && readyOrder[currentStatusIndex]?.id === socket.id;
  const myReadyIndex = readyOrder.findIndex(r => r.id === socket.id);

  useEffect(() => {
    socket.emit('join-session', {
      sessionId,
      userName,
      isLeader: propIsLeader,
      leaderToken: getLeaderToken('daily', sessionId),
      sessionName: propSessionName,
    });

    socket.on('session-state', (state) => {
      setIsLeader(state.myRole === 'leader');
      setParticipants(state.participants || []);
      setPhase(state.phase || 'lobby');
      setDuration(state.duration || 15);
      setLeaderParticipates(state.leaderParticipates ?? true);
      setSlotSeconds(state.slotSeconds || 0);
      setTimerRemaining(state.timer?.remaining ?? 0);
      setTimerActive(state.timer?.active ?? false);
      setReadyOrder(state.readyOrder || []);
      setCurrentStatusIndex(state.currentStatusIndex ?? -1);
      if (state.name) setSessionDisplayName(state.name);
      if (state.readyOrder?.some(r => r.id === socket.id)) setAmIReady(true);
      if (state.phase === 'status' && state.currentStatusIndex >= 0) {
        setCurrentStatusUserId(state.readyOrder[state.currentStatusIndex]?.id ?? null);
      }
    });

    socket.on('participants-updated', (list) => setParticipants(list));
    socket.on('duration-updated', (d) => setDuration(d));
    socket.on('leader-participates-updated', (v) => setLeaderParticipates(v));

    socket.on('prep-started', ({ slotSeconds: ss, remaining }) => {
      setPhase('prep');
      setSlotSeconds(ss);
      setTimerRemaining(remaining);
      setTimerActive(true);
    });

    socket.on('timer-tick', (remaining) => setTimerRemaining(remaining));

    socket.on('timer-paused', (remaining) => {
      setTimerActive(false);
      setTimerRemaining(remaining);
    });

    socket.on('timer-modified', (remaining) => setTimerRemaining(remaining));

    socket.on('timer-reset', (remaining) => {
      setTimerActive(false);
      setTimerRemaining(remaining);
    });

    socket.on('prep-timer-finished', () => {
      setTimerActive(false);
      setTimerRemaining(0);
    });

    socket.on('user-ready-update', ({ participantId, readyOrder: ro }) => {
      setReadyOrder(ro);
      if (participantId === socket.id) setAmIReady(true);
    });

    socket.on('all-ready', () => setAllReady(true));

    socket.on('status-phase-started', ({ readyOrder: ro, slotSeconds: ss }) => {
      setPhase('status');
      setReadyOrder(ro);
      setSlotSeconds(ss);
      setTimerRemaining(ss);
      setTimerActive(false);
      setCurrentStatusIndex(0);
      setCurrentStatusUserId(ro[0]?.id ?? null);
      setUserTimerRunning(false);
    });

    socket.on('user-timer-started', ({ userId, index, remaining }) => {
      setCurrentStatusIndex(index);
      setCurrentStatusUserId(userId);
      setTimerRemaining(remaining);
      setTimerActive(true);
      setUserTimerRunning(true);
    });

    socket.on('status-timer-finished', () => {
      setTimerActive(false);
      setUserTimerRunning(false);
    });

    socket.on('next-user-ready', ({ index, userId, remaining }) => {
      setCurrentStatusIndex(index);
      setCurrentStatusUserId(userId);
      setTimerRemaining(remaining);
      setTimerActive(false);
      setUserTimerRunning(false);
    });

    socket.on('daily-ended', ({ htmlExport }) => {
      const blob = new Blob([htmlExport], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `daily-${sessionId}-${new Date().toISOString().slice(0, 10)}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setPhase('ended');
      setSessionEnded(true);
    });

    socket.on('daily-ended-notification', () => {
      setPhase('ended');
      setSessionEnded(true);
    });

    socket.on('session-error', ({ message }) => setError(message));

    return () => {
      ['session-state', 'participants-updated', 'duration-updated', 'leader-participates-updated', 'prep-started',
        'timer-tick', 'timer-paused', 'timer-modified', 'timer-reset', 'prep-timer-finished',
        'user-ready-update', 'all-ready', 'status-phase-started', 'user-timer-started',
        'status-timer-finished', 'next-user-ready', 'daily-ended', 'daily-ended-notification',
        'session-error'].forEach(ev => socket.off(ev));
    };
  }, [socket, sessionId, userName, propIsLeader, propSessionName]);

  // Focus modify input when shown
  useEffect(() => {
    if (showModifyTimer) modifyInputRef.current?.focus();
  }, [showModifyTimer]);

  // — Leader actions —
  const handleSetLeaderParticipates = (val) => {
    setLeaderParticipates(val);
    socket.emit('set-leader-participates', { sessionId, participates: val });
  };

  const handleSetDuration = (val) => {
    const d = Math.max(1, Math.min(120, parseInt(val) || 15));
    setDuration(d);
    socket.emit('set-daily-duration', { sessionId, duration: d });
  };
  const handleStartPrep = () => socket.emit('start-daily-prep', { sessionId });
  const handlePauseTimer = () => socket.emit('pause-timer', { sessionId });
  const handleResumeTimer = () => socket.emit('resume-timer', { sessionId });
  const handleResetTimer = () => socket.emit('reset-timer', { sessionId });
  const handleModifyTimer = () => {
    const parsed = parseFloat(modifyTimerInput);
    if (!isNaN(parsed) && parsed >= 0) {
      socket.emit('modify-timer', { sessionId, newSeconds: Math.round(parsed * 60) });
      setShowModifyTimer(false);
      setModifyTimerInput('');
    }
  };
  const handleStartStatus = () => socket.emit('start-status-phase', { sessionId });
  const handleStartUserTimer = () => socket.emit('start-user-timer', { sessionId });
  const handleNextUser = () => socket.emit('next-user', { sessionId });
  const handleEndDaily = () => { socket.emit('end-daily', { sessionId }); setShowConfirmEnd(false); };

  // — Member actions —
  const handleReady = () => {
    const items = myItemsText.split('\n').map(l => l.trim()).filter(l => l);
    socket.emit('user-ready', { sessionId, items });
  };
  const handleUserDone = () => socket.emit('user-done', { sessionId });

  const shareLink = `${window.location.origin}/daily?session=${sessionId}`;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(shareLink).then(() => {
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  // — Timer controls block (leader only) —
  const renderTimerControls = () => (
    <div className="flex flex-wrap items-center gap-2 justify-center">
      {timerActive ? (
        <button onClick={handlePauseTimer} className="flex items-center gap-1 px-4 py-2 bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 rounded-xl font-medium hover:bg-amber-200 dark:hover:bg-amber-900/70 transition-colors text-sm">
          ⏸ Pausar
        </button>
      ) : (
        <button onClick={handleResumeTimer} className="flex items-center gap-1 px-4 py-2 bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-300 rounded-xl font-medium hover:bg-green-200 dark:hover:bg-green-900/70 transition-colors text-sm">
          ▶ Reanudar
        </button>
      )}
      <button onClick={handleResetTimer} className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl font-medium hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors text-sm">
        ↺ Reiniciar
      </button>
      {!showModifyTimer ? (
        <button onClick={() => setShowModifyTimer(true)} className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl font-medium hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors text-sm">
          ✏️ Modificar
        </button>
      ) : (
        <div className="flex items-center gap-2">
          <input
            ref={modifyInputRef}
            type="number"
            min="0"
            max="60"
            step="0.5"
            value={modifyTimerInput}
            onChange={(e) => setModifyTimerInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleModifyTimer(); if (e.key === 'Escape') { setShowModifyTimer(false); setModifyTimerInput(''); } }}
            className="w-20 px-2 py-2 border-2 border-amber-400 rounded-xl text-center text-sm font-mono bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100"
            placeholder="min"
          />
          <button onClick={handleModifyTimer} className="px-3 py-2 bg-amber-500 text-white rounded-xl text-sm font-semibold hover:bg-amber-600 transition-colors">✓</button>
          <button onClick={() => { setShowModifyTimer(false); setModifyTimerInput(''); }} className="px-3 py-2 bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-xl text-sm hover:bg-gray-300 transition-colors">✕</button>
        </div>
      )}
    </div>
  );

  // — Big Timer display —
  const renderTimer = () => (
    <div className="text-center mb-2">
      <div className={`text-7xl md:text-8xl font-mono font-bold tabular-nums transition-colors ${timerColor} ${timerActive ? 'animate-pulse' : ''}`}>
        {formatTime(timerRemaining)}
      </div>
      <div className="mt-3 mx-auto max-w-xs h-2.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-1000 ${barColor}`}
          style={{ width: `${Math.min(100, timerPct)}%` }}
        />
      </div>
    </div>
  );

  // — Participant pill —
  const renderParticipant = (p, extra = null) => (
    <div key={p.id || p.name} className="flex items-center gap-2 px-3 py-2 bg-white dark:bg-gray-800 rounded-xl border border-amber-100 dark:border-amber-900/40 text-sm">
      <span className="text-base">{p.isLeader ? '👑' : '👤'}</span>
      <span className="font-medium text-gray-800 dark:text-gray-100 truncate">{p.name}</span>
      {extra}
    </div>
  );

  // ═══════════════════════════════════════════
  // LOBBY PHASE
  // ═══════════════════════════════════════════
  const renderLobby = () => (
    <div className="max-w-3xl mx-auto">
      <div className="grid md:grid-cols-2 gap-6">

        {/* Participants panel */}
        <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-soft p-6">
          <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-4 flex items-center gap-2">
            <span>👥</span> Participantes ({numParticipants})
          </h3>
          <div className="space-y-2">
            {participants.map(p => renderParticipant(p))}
          </div>
          {numParticipants === 0 && (
            <p className="text-gray-400 dark:text-gray-500 text-sm text-center py-4">Esperando participantes...</p>
          )}
        </div>

        {/* Config / Waiting panel */}
        {isLeader ? (
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-soft p-6 flex flex-col">
            <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-5 flex items-center gap-2">
              <span>⚙️</span> Configurar Daily
            </h3>

            <label className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">
              Duración total: <span className="text-amber-600 dark:text-amber-400 font-bold">{duration} min</span>
            </label>
            <input
              type="range"
              min={1}
              max={60}
              step={1}
              value={duration}
              onChange={(e) => handleSetDuration(e.target.value)}
              className="w-full accent-amber-500 mb-2"
            />
            <div className="flex justify-between text-xs text-gray-400 mb-4">
              <span>1 min</span><span>60 min</span>
            </div>

            <div className="bg-amber-50 dark:bg-amber-900/20 rounded-2xl p-4 mb-4 text-sm text-amber-800 dark:text-amber-300">
              <p className="font-semibold mb-1">Distribución estimada</p>
              <p>📋 Prep: <span className="font-mono font-bold">{formatTime(previewSlotSec)}</span></p>
              <p>🎤 Por persona: <span className="font-mono font-bold">{formatTime(previewSlotSec)}</span></p>
              {numParticipants > 0 && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                  ({previewNumStatus} en status + 1 prep = {previewNumStatus + 1} slots)
                </p>
              )}
            </div>

            <label className="flex items-center gap-3 cursor-pointer mb-6 px-1 select-none">
              <input
                type="checkbox"
                checked={leaderParticipates}
                onChange={(e) => handleSetLeaderParticipates(e.target.checked)}
                className="w-4 h-4 accent-amber-500 flex-shrink-0"
              />
              <span className="text-sm text-gray-600 dark:text-gray-300">
                Incluir mi Status en la ronda
              </span>
            </label>

            <button
              onClick={handleStartPrep}
              disabled={numParticipants === 0}
              className="mt-auto w-full bg-gradient-to-r from-amber-500 to-orange-500 text-white py-3 rounded-2xl font-semibold hover:from-amber-400 hover:to-orange-400 transition-all shadow-medium disabled:opacity-40 disabled:cursor-not-allowed"
            >
              ▶ Iniciar Daily Prep
            </button>
          </div>
        ) : (
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-soft p-6 flex flex-col items-center justify-center text-center">
            <div className="text-5xl mb-4 animate-bounce">⏳</div>
            <p className="font-semibold text-gray-700 dark:text-gray-200 mb-2">Esperando al líder...</p>
            <p className="text-sm text-gray-400 dark:text-gray-500">El líder configurará la duración e iniciará el daily</p>
          </div>
        )}
      </div>
    </div>
  );

  // ═══════════════════════════════════════════
  // PREP PHASE
  // ═══════════════════════════════════════════
  const renderPrep = () => (
    <div className="max-w-4xl mx-auto">
      {/* Timer */}
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-soft p-6 mb-5 text-center">
        <p className="text-sm font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-widest mb-3">
          📋 Daily Prep — Anotá tus puntos
        </p>
        {renderTimer()}
        {isLeader && (
          <div className="mt-4">
            {renderTimerControls()}
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {/* Textarea + ready button (hidden for leader when not participating) */}
        {(!isLeader || leaderParticipates) ? (
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-soft p-6 flex flex-col">
            <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-3">
              ✍️ Mis puntos del daily
            </h3>
            <textarea
              value={myItemsText}
              onChange={(e) => setMyItemsText(e.target.value)}
              disabled={amIReady}
              placeholder={'¿Qué hice ayer?\n¿Qué haré hoy?\n¿Tengo algún impedimento?'}
              className="flex-1 min-h-[140px] resize-none w-full px-4 py-3 border-2 border-gray-200 dark:border-gray-600 rounded-2xl focus:ring-2 focus:ring-amber-500 focus:border-amber-500 text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700 placeholder-gray-400 dark:placeholder-gray-500 text-sm leading-relaxed disabled:opacity-60 transition-all"
            />
            <button
              onClick={handleReady}
              disabled={amIReady}
              className={`mt-4 w-full py-3 rounded-2xl font-bold text-lg transition-all shadow-medium ${
                amIReady
                  ? 'bg-green-500 text-white cursor-default'
                  : 'bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-400 hover:to-orange-400 hover:-translate-y-0.5 hover:shadow-large'
              }`}
            >
              {amIReady ? `✅ Listo! (✋ #${myReadyIndex + 1})` : '✋ Estoy Listo'}
            </button>
          </div>
        ) : (
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-soft p-6 flex flex-col items-center justify-center text-center">
            <div className="text-4xl mb-3">🎛️</div>
            <p className="font-semibold text-gray-600 dark:text-gray-300 mb-1">Controlando el Daily</p>
            <p className="text-sm text-gray-400 dark:text-gray-500">No participás en el Status</p>
          </div>
        )}

        {/* Ready order + start status (visible to all, actions only leader) */}
        <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-soft p-6 flex flex-col">
          <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-3 flex items-center gap-2">
            <span>✋</span> Listos ({readyOrder.length}/{numParticipants})
            {allReady && <span className="text-green-500 text-xs font-bold ml-1">¡Todos!</span>}
          </h3>

          <div className="flex-1 space-y-2 min-h-[120px]">
            {readyOrder.length === 0 && (
              <p className="text-gray-400 dark:text-gray-500 text-sm py-4 text-center">Esperando que los participantes estén listos...</p>
            )}
            {readyOrder.map((r, i) => (
              <div key={r.id} className="flex items-center gap-3 px-3 py-2 bg-amber-50 dark:bg-amber-900/20 rounded-xl text-sm">
                <span className="text-xl">✋</span>
                <span className="font-bold text-amber-700 dark:text-amber-300">#{i + 1}</span>
                <span className="font-medium text-gray-800 dark:text-gray-100">{r.name}</span>
                {r.items?.length > 0 && (
                  <span className="ml-auto text-xs text-gray-400">{r.items.length} punto{r.items.length !== 1 ? 's' : ''}</span>
                )}
              </div>
            ))}
          </div>

          {isLeader && (
            <button
              onClick={handleStartStatus}
              className={`mt-4 w-full py-3 rounded-2xl font-bold text-base transition-all shadow-medium ${
                allReady || readyOrder.length > 0
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white hover:from-amber-400 hover:to-orange-400 hover:-translate-y-0.5'
                  : 'bg-gray-200 dark:bg-gray-700 text-gray-400 dark:text-gray-500'
              }`}
            >
              {allReady ? '🎤 Iniciar Status (todos listos)' : `🎤 Iniciar Status (${readyOrder.length}/${numParticipants})`}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  // ═══════════════════════════════════════════
  // STATUS PHASE
  // ═══════════════════════════════════════════
  const renderStatus = () => {
    const currentUser = readyOrder[currentStatusIndex];
    const isLast = currentStatusIndex >= readyOrder.length - 1;

    return (
      <div className="max-w-4xl mx-auto">
        <div className="grid md:grid-cols-3 gap-5">

          {/* Main panel: current user + timer */}
          <div className="md:col-span-2 space-y-4">

            {/* Active user banner */}
            <div className={`rounded-3xl p-6 text-center ${isMyTurn ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-large' : 'bg-white dark:bg-gray-800 shadow-soft'}`}>
              <p className={`text-xs font-bold uppercase tracking-widest mb-2 ${isMyTurn ? 'text-white/80' : 'text-amber-600 dark:text-amber-400'}`}>
                🎤 En turno ahora
              </p>
              <p className={`text-3xl font-bold mb-1 ${isMyTurn ? 'text-white' : 'text-gray-800 dark:text-gray-100'}`}>
                {isMyTurn ? '¡Es tu turno!' : currentUser?.name || '—'}
              </p>
              <p className={`text-sm ${isMyTurn ? 'text-white/70' : 'text-gray-500 dark:text-gray-400'}`}>
                {currentStatusIndex + 1} de {readyOrder.length}
              </p>
            </div>

            {/* Timer */}
            <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-soft p-6">
              {renderTimer()}
              {isLeader && (
                <div className="mt-4 space-y-3">
                  {renderTimerControls()}
                  <div className="flex gap-3 justify-center pt-2">
                    <button
                      onClick={handleStartUserTimer}
                      disabled={userTimerRunning}
                      className="px-6 py-2.5 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-xl font-bold hover:from-green-400 hover:to-emerald-400 transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-medium"
                    >
                      ▶ Play
                    </button>
                    <button
                      onClick={handleNextUser}
                      className={`px-6 py-2.5 rounded-xl font-bold transition-all shadow-medium text-white ${
                        isLast
                          ? 'bg-gradient-to-r from-red-500 to-rose-500 hover:from-red-400 hover:to-rose-400'
                          : 'bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-400 hover:to-indigo-400'
                      }`}
                    >
                      {isLast ? '✅ Finalizar Daily' : 'Siguiente →'}
                    </button>
                  </div>
                </div>
              )}

              {/* Active member: done button */}
              {isMyTurn && !isLeader && userTimerRunning && (
                <div className="mt-4 text-center">
                  <button
                    onClick={handleUserDone}
                    className="px-8 py-3 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-2xl font-bold text-lg hover:from-green-400 hover:to-emerald-400 transition-all shadow-medium hover:-translate-y-0.5"
                  >
                    ✅ Listo, terminé
                  </button>
                </div>
              )}

              {/* Waiting member message */}
              {!isMyTurn && !isLeader && (
                <p className="text-center text-gray-400 dark:text-gray-500 text-sm mt-4">
                  Escuchando a <span className="font-semibold text-gray-600 dark:text-gray-300">{currentUser?.name}</span>…
                </p>
              )}
            </div>

            {/* My items (shown to me when it's my turn) */}
            {isMyTurn && (() => {
              const myEntry = readyOrder.find(r => r.id === socket.id);
              return myEntry?.items?.length > 0 ? (
                <div className="bg-amber-50 dark:bg-amber-900/20 rounded-3xl p-5">
                  <p className="text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-amber-400 mb-3">Tus puntos</p>
                  <ul className="space-y-2">
                    {myEntry.items.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-200">
                        <span className="text-amber-500 font-bold mt-0.5">•</span> {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })()}
          </div>

          {/* Queue sidebar */}
          <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-soft p-5">
            <h3 className="font-semibold text-gray-700 dark:text-gray-200 mb-4 flex items-center gap-2 text-sm">
              <span>📋</span> Cola de turnos
            </h3>
            <div className="space-y-2">
              {readyOrder.map((r, i) => {
                const isDone = i < currentStatusIndex;
                const isCurrent = i === currentStatusIndex;
                const isWaiting = i > currentStatusIndex;
                return (
                  <div
                    key={r.id}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm transition-all ${
                      isCurrent ? 'bg-amber-100 dark:bg-amber-900/40 border-2 border-amber-400' :
                      isDone ? 'bg-green-50 dark:bg-green-900/20 opacity-60' :
                      'bg-gray-50 dark:bg-gray-700/50'
                    }`}
                  >
                    <span className="text-base flex-shrink-0">
                      {isDone ? '✅' : isCurrent ? '🎤' : '⏳'}
                    </span>
                    <span className={`font-medium truncate ${isCurrent ? 'text-amber-800 dark:text-amber-200' : 'text-gray-700 dark:text-gray-300'}`}>
                      {r.name}
                    </span>
                    <span className="ml-auto text-xs text-gray-400 flex-shrink-0">#{i + 1}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ═══════════════════════════════════════════
  // ENDED PHASE
  // ═══════════════════════════════════════════
  const renderEnded = () => (
    <div className="max-w-md mx-auto text-center">
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-soft p-10">
        <div className="text-6xl mb-4">🎉</div>
        <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">Daily terminado</h2>
        <p className="text-gray-500 dark:text-gray-400 mb-6">
          {isLeader ? 'El resumen fue descargado automáticamente.' : 'El líder cerró el daily.'}
        </p>
        <button
          onClick={onLeave}
          className="w-full bg-gradient-to-r from-amber-500 to-orange-500 text-white py-3 rounded-2xl font-semibold hover:from-amber-400 hover:to-orange-400 transition-all shadow-medium"
        >
          Volver al inicio
        </button>
      </div>
    </div>
  );

  // ═══════════════════════════════════════════
  // MAIN RENDER
  // ═══════════════════════════════════════════
  return (
    <div className="min-h-screen flex flex-col bg-amber-50 dark:bg-gray-900">

      {/* Header */}
      <header className="sticky top-0 z-10 bg-white dark:bg-gray-800 border-b border-amber-100 dark:border-gray-700 shadow-soft px-4 py-3 flex items-center gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xl select-none">☀️</span>
          <span className="font-bold text-amber-600 dark:text-amber-400 text-sm hidden sm:inline">1Daily</span>
          {sessionDisplayName && (
            <span className="text-gray-700 dark:text-gray-200 font-semibold truncate max-w-[150px] sm:max-w-xs text-sm">
              · {sessionDisplayName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto flex-shrink-0">
          {/* Phase badge */}
          {phase !== 'ended' && (
            <span className={`hidden sm:inline text-xs font-bold px-2 py-1 rounded-full ${
              phase === 'lobby' ? 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400' :
              phase === 'prep' ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300' :
              'bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300'
            }`}>
              {phase === 'lobby' ? '🚪 Lobby' : phase === 'prep' ? '📋 Prep' : '🎤 Status'}
            </span>
          )}

          {/* Room code */}
          <button
            onClick={handleCopyCode}
            className="flex items-center gap-1 px-2 py-1 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg text-xs font-mono font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition-colors"
            title="Copiar código de sala"
          >
            {copySuccess ? '✓ Copiado' : `# ${sessionId}`}
          </button>

          {/* Dark mode */}
          <button
            onClick={toggleDarkMode}
            className="p-2 rounded-xl bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            title="Modo oscuro"
          >
            {darkMode ? '☀️' : '🌙'}
          </button>

          {/* Leave / End */}
          {isLeader && phase !== 'ended' ? (
            <button
              onClick={() => setShowConfirmEnd(true)}
              className="px-3 py-1.5 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-xl text-sm font-semibold hover:bg-red-200 dark:hover:bg-red-900/50 transition-colors"
            >
              Cerrar Daily
            </button>
          ) : (
            <button
              onClick={onLeave}
              className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl text-sm font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            >
              Salir
            </button>
          )}
        </div>
      </header>

      {/* Error banner */}
      {error && (
        <div className="bg-red-100 dark:bg-red-900/30 border-b border-red-200 dark:border-red-800 px-4 py-2 text-center text-sm text-red-600 dark:text-red-400">
          ⚠️ {error}
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 p-4 md:p-6">
        {phase === 'lobby' && renderLobby()}
        {phase === 'prep' && renderPrep()}
        {phase === 'status' && renderStatus()}
        {phase === 'ended' && renderEnded()}
      </main>

      {/* Confirm end modal */}
      <ConfirmModal
        isOpen={showConfirmEnd}
        title="¿Cerrar el Daily?"
        message="Se descargará el resumen HTML con los puntos de todos los participantes. Esta acción no se puede deshacer."
        onConfirm={handleEndDaily}
        onClose={() => setShowConfirmEnd(false)}
      />
    </div>
  );
}

export default DailyRoom;
