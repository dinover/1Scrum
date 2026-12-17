import { getLeaderToken } from '../../../shared/roomCode';
import { useState, useEffect, useRef } from 'react';
import Column from './Column';
import TimerControl from './TimerControl';
import YouTubeControl from './YouTubeControl';
import ConfirmModal from '../../../shared/components/ConfirmModal';
import Toast from '../../../shared/components/Toast';

function RetroRoom({ socket, userName, roomId, retroName, isLeader: initialIsLeader, onLeave, darkMode, toggleDarkMode }) {
  const [participants, setParticipants] = useState([]);
  const [columns, setColumns] = useState([]);
  const [timer, setTimer] = useState({ active: false, remaining: 0 });
  const [youtubeUrl, setYoutubeUrl] = useState(null);
  const [shareLink, setShareLink] = useState('');
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [showRetroEndedModal, setShowRetroEndedModal] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState('success');
  const [htmlExport, setHtmlExport] = useState(null);
  const [actualRetroName, setActualRetroName] = useState(retroName || '');
  const [isLeader, setIsLeader] = useState(initialIsLeader);
  const [hasJoined, setHasJoined] = useState(false);
  const [lastJoinedRoomId, setLastJoinedRoomId] = useState(null);
  const [logoRotating, setLogoRotating] = useState(false);

  const isProcessingRoomStateRef = useRef(false);
  const lastProcessedRoomStateRef = useRef(null);
  const hasConnectedOnceRef = useRef(false);

  useEffect(() => {
    if (roomId !== lastJoinedRoomId) { setHasJoined(false); setLastJoinedRoomId(roomId); }
  }, [roomId, lastJoinedRoomId]);

  // Re-join automatically on socket reconnection (e.g. server restart)
  useEffect(() => {
    const handleConnect = () => {
      if (hasConnectedOnceRef.current) {
        setHasJoined(false);
      }
      hasConnectedOnceRef.current = true;
    };
    socket.on('connect', handleConnect);
    return () => socket.off('connect', handleConnect);
  }, [socket]);

  // Handle room-error (room gone after server restart)
  useEffect(() => {
    if (!roomId) return;
    const handleRoomError = ({ message, soft }) => {
      setToastMessage(soft ? message : `No se pudo entrar a la sala: ${message}`);
      setToastType('error');
      setShowToast(true);
      // "soft": aviso dentro de la sala (por ejemplo, sin lugar para más imágenes); no hay que salir
      if (!soft) setTimeout(onLeave, 2500);
    };
    socket.on('room-error', handleRoomError);
    return () => socket.off('room-error', handleRoomError);
  }, [roomId, socket, onLeave]);

  // Join room
  useEffect(() => {
    if (!roomId || hasJoined) return;
    const link = `${window.location.origin}/retro?room=${roomId}`;
    setShareLink(link);

    if (!socket.connected) socket.connect();

    const joinRoom = () => {
      const selectedStyle = localStorage.getItem('1scrum_retro_pendingStyle') || 'classic';
      socket.emit('join-room', { roomId, userName, isLeader, leaderToken: getLeaderToken('retro', roomId), retroName: retroName || '', retroStyle: selectedStyle });
      localStorage.removeItem('1scrum_retro_pendingStyle');
      setHasJoined(true);
    };

    if (socket.connected) joinRoom();
    else { socket.once('connect', joinRoom); socket.connect(); }

    return () => socket.off('connect');
  }, [roomId, userName, retroName, socket, hasJoined]);

  // Room state
  useEffect(() => {
    if (!roomId) return;
    const handleRoomState = (roomState) => {
      if (isProcessingRoomStateRef.current) return;
      const stateKey = `${roomState.myRole}-${JSON.stringify(roomState.participants?.map(p => p.id))}`;
      if (lastProcessedRoomStateRef.current === stateKey) return;
      isProcessingRoomStateRef.current = true;
      lastProcessedRoomStateRef.current = stateKey;

      setParticipants(roomState.participants || []);
      if (roomState.myRole) {
        const newIsLeader = roomState.myRole === 'leader';
        setIsLeader(prev => prev !== newIsLeader ? newIsLeader : prev);
      }
      setColumns(roomState.columns?.length > 0 ? roomState.columns : [
        { id: 'continue', title: 'Continue', cards: [] },
        { id: 'stop', title: 'Stop', cards: [] },
        { id: 'start', title: 'Start', cards: [] }
      ]);
      setTimer(roomState.timer || { active: false, remaining: 0 });
      setYoutubeUrl(roomState.youtubeUrl || null);
      if (roomState.name) setActualRetroName(roomState.name);
      setTimeout(() => { isProcessingRoomStateRef.current = false; }, 500);
    };

    socket.on('room-state', handleRoomState);
    return () => { socket.off('room-state', handleRoomState); isProcessingRoomStateRef.current = false; lastProcessedRoomStateRef.current = null; };
  }, [roomId, socket]);

  // Participants
  useEffect(() => {
    if (!roomId) return;
    socket.on('participants-updated', setParticipants);
    return () => socket.off('participants-updated', setParticipants);
  }, [roomId, socket]);

  // Retro name
  useEffect(() => {
    if (!roomId) return;
    socket.on('retro-name-updated', setActualRetroName);
    return () => socket.off('retro-name-updated', setActualRetroName);
  }, [roomId, socket]);

  // Columns
  useEffect(() => {
    if (!roomId) return;
    const onAdded = (column) => {
      setColumns(prev => [...prev, column]);
      if (isLeader) { setToastMessage(`Columna agregada: "${column.title}"`); setToastType('success'); setShowToast(true); }
    };
    const onTitleUpdated = ({ columnId, title }) => setColumns(prev => prev.map(col => col.id === columnId ? { ...col, title } : col));
    const onDeleted = ({ columnId }) => {
      let colTitle = null;
      setColumns(prev => { const c = prev.find(col => col.id === columnId); if (c && isLeader) colTitle = c.title; return prev.filter(col => col.id !== columnId); });
      if (colTitle && isLeader) { setToastMessage(`⚠️ Columna eliminada: "${colTitle}"`); setToastType('warning'); setShowToast(true); }
    };
    const onSorted = ({ columnId, cards }) => setColumns(prev => prev.map(col => col.id === columnId ? { ...col, cards } : col));
    const onReordered = (cols) => setColumns(cols);

    socket.on('column-added', onAdded);
    socket.on('column-title-updated', onTitleUpdated);
    socket.on('column-deleted', onDeleted);
    socket.on('column-sorted', onSorted);
    socket.on('columns-reordered', onReordered);
    return () => { socket.off('column-added', onAdded); socket.off('column-title-updated', onTitleUpdated); socket.off('column-deleted', onDeleted); socket.off('column-sorted', onSorted); socket.off('columns-reordered', onReordered); };
  }, [roomId, socket, isLeader]);

  // Cards
  useEffect(() => {
    if (!roomId) return;
    const onAdded = ({ columnId, card }) => {
      setColumns(prev => prev.map(col => col.id === columnId ? { ...col, cards: [card, ...col.cards] } : col));
      if (card.authorId === socket.id) { setToastMessage('Card agregada'); setToastType('success'); setShowToast(true); }
    };
    const onUpdated = ({ columnId, card }) => setColumns(prev => prev.map(col => col.id === columnId ? { ...col, cards: col.cards.map(c => c.id === card.id ? card : c) } : col));
    const onDeleted = ({ columnId, cardId }) => {
      let wasMe = false;
      setColumns(prev => prev.map(col => { if (col.id === columnId) { const c = col.cards.find(c => c.id === cardId); if (c?.authorId === socket.id) wasMe = true; return { ...col, cards: col.cards.filter(c => c.id !== cardId) }; } return col; }));
      if (wasMe) { setToastMessage('Card eliminada'); setToastType('success'); setShowToast(true); }
    };
    const onVoted = ({ columnId, cardId, card }) => setColumns(prev => prev.map(col => col.id === columnId ? { ...col, cards: col.cards.map(c => c.id === cardId ? card : c) } : col));

    socket.on('card-added', onAdded); socket.on('card-updated', onUpdated); socket.on('card-deleted', onDeleted); socket.on('card-voted', onVoted);
    return () => { socket.off('card-added', onAdded); socket.off('card-updated', onUpdated); socket.off('card-deleted', onDeleted); socket.off('card-voted', onVoted); };
  }, [roomId, socket]);

  // Timer
  useEffect(() => {
    if (!roomId) return;
    socket.on('timer-started', (t) => setTimer({ active: true, remaining: t.remaining }));
    socket.on('timer-update', (remaining) => setTimer(prev => ({ ...prev, remaining })));
    socket.on('timer-stopped', () => setTimer({ active: false, remaining: 0 }));
    socket.on('timer-finished', () => { setTimer({ active: false, remaining: 0 }); setToastMessage('⏱️ Tiempo agotado'); setToastType('warning'); setShowToast(true); });
    return () => { socket.off('timer-started'); socket.off('timer-update'); socket.off('timer-stopped'); socket.off('timer-finished'); };
  }, [roomId, socket]);

  // YouTube
  useEffect(() => {
    if (!roomId) return;
    socket.on('youtube-url-updated', setYoutubeUrl);
    return () => socket.off('youtube-url-updated', setYoutubeUrl);
  }, [roomId, socket]);

  // End retro
  useEffect(() => {
    if (!roomId) return;
    const downloadHTML = (html) => {
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `retrospectiva-${roomId}-${Date.now()}.html`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
    };
    socket.on('retro-ended', ({ htmlExport }) => { setHtmlExport(htmlExport); setShowEndModal(true); downloadHTML(htmlExport); });
    socket.on('retro-ended-notification', () => setShowRetroEndedModal(true));
    return () => { socket.off('retro-ended'); socket.off('retro-ended-notification'); };
  }, [roomId, socket]);

  const handleAddColumn = () => socket.emit('add-column', { roomId, title: 'Nueva columna' });
  const handleUpdateColumnTitle = (columnId, title) => socket.emit('update-column-title', { roomId, columnId, title });
  const handleDeleteColumn = (columnId) => socket.emit('delete-column', { roomId, columnId });
  const handleSortColumn = (columnId) => socket.emit('sort-column-by-votes', { roomId, columnId });
  const handleReorderColumns = (draggedColumnId, targetColumnId) => socket.emit('reorder-columns', { roomId, draggedColumnId, targetColumnId });
  const handleEndRetro = () => { socket.emit('end-retro', { roomId }); setShowEndConfirm(false); };

  const downloadHTML = (html) => {
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `retrospectiva-${roomId}-${Date.now()}.html`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  };

  const copyShareLink = () => {
    navigator.clipboard.writeText(shareLink);
    setToastMessage('¡Link copiado!'); setToastType('success'); setShowToast(true);
  };

  const formatTime = (ms) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  };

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
            <div className="flex items-center gap-3 min-w-0">
              <button onClick={handleLogoClick} title="Alternar modo oscuro"
                className="flex-shrink-0 transition-transform duration-300 hover:scale-105 active:scale-95">
                <img src="/logo.png" alt="1Retro"
                  className={`h-9 w-auto select-none logo-glow ${logoRotating ? 'animate-spin-once' : ''}`} />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {actualRetroName && (
                    <span className="text-sm font-semibold text-gray-800 dark:text-gray-100 truncate">{actualRetroName}</span>
                  )}
                  {isLeader && (
                    <span className="flex-shrink-0 px-2 py-0.5 bg-violet-100 dark:bg-violet-900/50 text-violet-700 dark:text-violet-300 rounded-full text-xs font-semibold">
                      👑 Leader
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-xs text-gray-400 dark:text-gray-500">Sala</span>
                  <span className="font-mono text-xs font-bold text-violet-700 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/30 px-1.5 py-0.5 rounded">
                    {roomId}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <button onClick={copyShareLink}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-xs font-semibold transition-colors duration-200 shadow-soft">
                📋 <span className="hidden sm:inline">Compartir</span>
              </button>
              <span className="flex items-center gap-1 px-3 py-1.5 bg-gray-100 dark:bg-gray-700 rounded-xl text-xs font-semibold text-gray-600 dark:text-gray-300">
                👥 {participants.length}
              </span>
              {isLeader
                ? <button onClick={() => setShowEndConfirm(true)}
                    className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white rounded-xl text-xs font-semibold transition-colors duration-200 shadow-soft">
                    Terminar
                  </button>
                : <button onClick={onLeave}
                    className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold transition-colors duration-200">
                    Salir
                  </button>
              }
            </div>
          </div>

          {/* Row 2 — participants · toolbar */}
          <div className="flex items-center justify-between gap-3 py-2 border-t border-gray-100 dark:border-gray-700/60 flex-wrap">
            <div className="flex flex-wrap gap-1.5">
              {participants.map(p => (
                <span key={p.id}
                  className={`px-3 py-1 rounded-full text-xs font-medium ${
                    p.isLeader
                      ? 'bg-violet-100 dark:bg-violet-900/50 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-700'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-600'
                  }`}>
                  {p.name}{p.isLeader && ' 👑'}
                </span>
              ))}
              {participants.length === 0 && (
                <span className="text-xs text-gray-400 dark:text-gray-500 italic">Conectando...</span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              {isLeader ? (
                <>
                  <TimerControl socket={socket} roomId={roomId} timer={timer} isLeader={isLeader} compact />
                  <button onClick={handleAddColumn}
                    className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-violet-50 dark:hover:bg-violet-900/30 text-gray-700 dark:text-gray-200 hover:text-violet-700 dark:hover:text-violet-300 border border-gray-200 dark:border-gray-600 hover:border-violet-300 dark:hover:border-violet-700 rounded-xl text-xs font-semibold transition-all duration-200">
                    + Columna
                  </button>
                  <YouTubeControl socket={socket} roomId={roomId} url={youtubeUrl} isLeader={isLeader} compact />
                </>
              ) : (
                <>
                  {timer.active && (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-xl">
                      <span className="text-sm">⏱️</span>
                      <span className="text-sm font-bold text-orange-600 dark:text-orange-400 font-mono">
                        {formatTime(timer.remaining)}
                      </span>
                    </div>
                  )}
                  {youtubeUrl && <YouTubeControl socket={socket} roomId={roomId} url={youtubeUrl} isLeader={false} compact />}
                </>
              )}
            </div>
          </div>

        </div>
      </header>

      {/* Columns */}
      <main className="max-w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 overflow-x-auto">
        {columns.length === 0
          ? <div className="text-center py-12"><p className="text-gray-500 dark:text-gray-400">No hay columnas aún.</p></div>
          : (
            <div className="flex gap-6 min-w-fit justify-center">
              {columns.map((column) => (
                <Column
                  key={column.id}
                  column={column}
                  socket={socket}
                  roomId={roomId}
                  currentUser={userName}
                  currentUserId={socket.id}
                  isLeader={isLeader}
                  timerActive={timer.active}
                  onUpdateTitle={handleUpdateColumnTitle}
                  onDelete={handleDeleteColumn}
                  onSort={handleSortColumn}
                  onDragStart={(e) => { if (isLeader) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', column.id); e.currentTarget.style.opacity = '0.5'; } }}
                  onDragEnd={(e) => { e.currentTarget.style.opacity = '1'; }}
                  onDragOver={(e) => { if (isLeader) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } }}
                  onDrop={(e) => { if (isLeader) { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'); if (id !== column.id) handleReorderColumns(id, column.id); } }}
                />
              ))}
            </div>
          )
        }
      </main>

      <Toast message={toastMessage} isVisible={showToast} onClose={() => setShowToast(false)} type={toastType} />

      <ConfirmModal isOpen={showEndConfirm} onClose={() => setShowEndConfirm(false)} onConfirm={handleEndRetro} title="Terminar Retrospectiva" message="¿Seguro? Se generará un reporte HTML y la sala se cerrará." />

      {showRetroEndedModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 max-w-md w-full">
            <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-4">Retrospectiva Finalizada</h2>
            <p className="text-gray-600 dark:text-gray-300 mb-6">El Leader terminó la sesión.</p>
            <button onClick={() => { setShowRetroEndedModal(false); onLeave(); }} className="w-full bg-violet-700 text-white py-2 px-4 rounded-xl font-semibold hover:bg-violet-600 transition-colors">
              Volver al Inicio
            </button>
          </div>
        </div>
      )}

      {showEndModal && htmlExport && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 max-w-md w-full">
            <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-4">¡Retro Finalizada!</h2>
            <p className="text-gray-600 dark:text-gray-300 mb-4">El reporte HTML se descargó automáticamente.</p>
            <div className="flex gap-3">
              <button onClick={() => { setShowEndModal(false); onLeave(); }} className="flex-1 bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200 py-2 px-4 rounded-xl font-semibold hover:bg-gray-400 dark:hover:bg-gray-500 transition-colors">Cerrar</button>
              <button onClick={() => downloadHTML(htmlExport)} className="flex-1 bg-violet-700 text-white py-2 px-4 rounded-xl font-semibold hover:bg-violet-600 transition-colors">Descargar de nuevo</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default RetroRoom;
