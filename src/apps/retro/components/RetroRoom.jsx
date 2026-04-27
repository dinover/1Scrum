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

  useEffect(() => {
    if (roomId !== lastJoinedRoomId) { setHasJoined(false); setLastJoinedRoomId(roomId); }
  }, [roomId, lastJoinedRoomId]);

  // Join room
  useEffect(() => {
    if (!roomId || hasJoined) return;
    const link = `${window.location.origin}/retro?room=${roomId}`;
    setShareLink(link);

    if (!socket.connected) socket.connect();

    const joinRoom = () => {
      const selectedStyle = localStorage.getItem('1scrum_retro_pendingStyle') || 'classic';
      socket.emit('join-room', { roomId, userName, isLeader, retroName: retroName || '', retroStyle: selectedStyle });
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
      {/* Header */}
      <header className="bg-white/95 dark:bg-gray-800/95 shadow-soft border-b dark:border-gray-700 sticky top-0 z-40 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-start gap-4">
              <button onClick={handleLogoClick} title="Alternar modo oscuro" className="transition-transform duration-300 hover:scale-105">
                <img src={darkMode ? '/logoInverted.png' : '/logo.png'} alt="1Retro" className={`h-14 w-auto select-none ${logoRotating ? 'animate-spin-once' : ''}`} />
              </button>
              <div className="flex flex-col">
                <div className="flex items-center gap-3 mb-1">
                  {isLeader && <span className="px-3 py-1 bg-gradient-to-r from-violet-700 to-violet-600 text-white rounded-full text-xs font-semibold shadow-soft">👑 Leader</span>}
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  {actualRetroName && <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">{actualRetroName}</span>}
                  {actualRetroName && <span className="text-gray-300 dark:text-gray-600">•</span>}
                  <span className="text-sm text-gray-600 dark:text-gray-300">
                    Código: <span className="font-mono font-bold text-violet-700 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/30 px-2 py-0.5 rounded">{roomId}</span>
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={copyShareLink} className="px-4 py-2 bg-gradient-to-r from-violet-700 to-violet-600 text-white rounded-2xl hover:from-violet-600 hover:to-violet-500 transition-all duration-200 text-sm font-semibold shadow-soft hover:shadow-medium">
                📋 Compartir
              </button>
              <div className="px-4 py-2 bg-gray-100 dark:bg-gray-700 rounded-2xl text-center min-w-[80px]">
                <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Participantes</p>
                <p className="text-xl font-bold text-gray-800 dark:text-gray-100">{participants.length}</p>
              </div>
              {isLeader
                ? <button onClick={() => setShowEndConfirm(true)} className="px-5 py-2 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-2xl hover:from-red-600 hover:to-red-700 transition-all duration-200 font-semibold shadow-soft">Terminar</button>
                : <button onClick={onLeave} className="px-5 py-2 bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-2xl hover:bg-gray-300 dark:hover:bg-gray-600 transition-all duration-200 font-semibold">Salir</button>
              }
            </div>
          </div>

          {participants.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {participants.map(p => (
                <span key={p.id} className={`px-4 py-1.5 rounded-full text-sm font-medium shadow-soft ${p.isLeader ? 'bg-gradient-to-r from-violet-100 to-purple-100 dark:from-violet-900/50 dark:to-purple-900/50 text-violet-800 dark:text-violet-300 border border-violet-200 dark:border-violet-700' : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600'}`}>
                  {p.name} {p.isLeader && '👑'}
                </span>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Leader controls */}
      {isLeader && (
        <div className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border-b dark:border-gray-700 shadow-soft py-4">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap gap-3 items-center">
              <TimerControl socket={socket} roomId={roomId} timer={timer} isLeader={isLeader} />
              <button onClick={handleAddColumn} className="px-5 py-2.5 bg-gradient-to-r from-green-500 to-green-600 text-white rounded-2xl hover:from-green-600 hover:to-green-700 transition-all duration-200 font-semibold shadow-soft hover:shadow-medium transform hover:-translate-y-0.5">
                + Agregar Columna
              </button>
              <YouTubeControl socket={socket} roomId={roomId} url={youtubeUrl} isLeader={isLeader} />
            </div>
          </div>
        </div>
      )}

      {/* Member controls */}
      {!isLeader && (timer.active || youtubeUrl) && (
        <div className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border-b dark:border-gray-700 shadow-soft py-4">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap gap-3 items-center justify-center">
              {timer.active && (
                <div className="px-4 py-2 bg-gradient-to-r from-yellow-50 to-orange-50 dark:from-yellow-900/30 dark:to-orange-900/30 rounded-2xl border border-yellow-200 dark:border-yellow-800 shadow-soft">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">⏱️</span>
                    <div>
                      <p className="text-xs text-gray-600 dark:text-gray-400 font-medium uppercase tracking-wide leading-none">Tiempo</p>
                      <p className="text-lg font-bold bg-gradient-to-r from-orange-600 to-red-600 dark:from-orange-400 dark:to-red-400 bg-clip-text text-transparent leading-none">{formatTime(timer.remaining)}</p>
                    </div>
                  </div>
                </div>
              )}
              {youtubeUrl && <YouTubeControl socket={socket} roomId={roomId} url={youtubeUrl} isLeader={false} />}
            </div>
          </div>
        </div>
      )}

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
