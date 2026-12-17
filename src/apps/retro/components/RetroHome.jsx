import { ROOM_CODE_LENGTH, isRoomCode, normalizeRoomCode } from '../../../shared/roomCode';
import { useState, useEffect } from 'react';
import RetroStyleModal from './RetroStyleModal';

function RetroHome({ userName, onCreateRetro, onJoinRetro, socket, darkMode, onGoHub }) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showStyleModal, setShowStyleModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [retroName, setRetroName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');

  useEffect(() => {
    if (!socket) return;
    socket.on('room-error', ({ message }) => setJoinError(message || 'Sala no encontrada o inactiva'));
    return () => socket.off('room-error');
  }, [socket]);

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (retroName.trim()) { setShowCreateModal(false); setShowStyleModal(true); }
  };

  const handleStyleSelect = (styleId) => {
    onCreateRetro(retroName.trim(), styleId);
    setShowStyleModal(false);
    setRetroName('');
  };

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    const code = normalizeRoomCode(joinCode);
    if (isRoomCode(code)) {
      const ok = await onJoinRetro(code);
      if (ok === 'rate-limited') setJoinError('Demasiados intentos. Esperá un minuto y probá de nuevo.');
      else if (!ok) setJoinError('Sala no encontrada o inactiva');
      else setJoinError('');
    } else {
      setJoinError(`El código tiene ${ROOM_CODE_LENGTH} caracteres`);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-10 w-full max-w-md animate-fade-in">
        {/* Back to hub */}
        <button
          onClick={onGoHub}
          className="mb-6 flex items-center gap-2 text-sm text-gray-400 dark:text-gray-500 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
        >
          ← Volver a 1Scrum
        </button>

        <div className="text-center mb-10 select-none">
          <div className="mb-6 flex flex-col items-center">
            <img
              src={darkMode ? '/logoInverted.png' : '/logo.png'}
              alt="1Retro logo"
              className="h-40 w-auto select-none pointer-events-none logo-glow"
            />
            <div className="w-20 h-1 bg-gradient-to-r from-violet-700 to-violet-600 mx-auto rounded-full mt-3" />
          </div>
          <p className="text-xl font-medium text-gray-700 dark:text-gray-200 select-none">
            Hola <span className="font-semibold text-violet-700 dark:text-violet-400">{userName}</span>!
          </p>
          <p className="text-gray-500 dark:text-gray-400 mt-1 select-none">¿Qué haremos hoy?</p>
        </div>

        <div className="space-y-3">
          <button
            onClick={() => setShowCreateModal(true)}
            className="w-full bg-gradient-to-r from-violet-700 to-violet-600 text-white py-4 rounded-2xl font-semibold text-lg hover:from-violet-600 hover:to-violet-500 transition-all duration-200 shadow-medium hover:shadow-large transform hover:-translate-y-0.5"
          >
            ✨ Crear Retro
          </button>
          <button
            onClick={() => setShowJoinModal(true)}
            className="w-full bg-white dark:bg-gray-700 border-2 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 py-4 rounded-2xl font-semibold text-lg hover:border-violet-300 dark:hover:border-violet-600 hover:bg-violet-50 dark:hover:bg-violet-900/30 transition-all duration-200 shadow-soft hover:shadow-medium transform hover:-translate-y-0.5"
          >
            🚪 Ingresar a Retro
          </button>
        </div>

        {/* Create modal */}
        {showCreateModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
            <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-8 max-w-md w-full animate-scale-in">
              <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-2">Nueva Retrospectiva</h2>
              <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">Dale un nombre a tu sesión</p>
              <form onSubmit={handleCreateSubmit}>
                <input
                  type="text"
                  value={retroName}
                  onChange={(e) => setRetroName(e.target.value)}
                  className="w-full px-5 py-4 border-2 border-gray-200 dark:border-gray-600 rounded-2xl focus:ring-2 focus:ring-violet-500 focus:border-violet-500 mb-6 text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700 placeholder-gray-400 dark:placeholder-gray-500 transition-all duration-200"
                  placeholder="Nombre de la retrospectiva"
                  autoFocus
                  required
                />
                <div className="flex gap-3">
                  <button type="button" onClick={() => { setShowCreateModal(false); setRetroName(''); }} className="flex-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 py-3 px-4 rounded-2xl font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200">
                    Cancelar
                  </button>
                  <button type="submit" className="flex-1 bg-gradient-to-r from-violet-700 to-violet-600 text-white py-3 px-4 rounded-2xl font-semibold hover:from-violet-600 hover:to-violet-500 transition-all duration-200 shadow-medium">
                    Siguiente
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {showStyleModal && (
          <RetroStyleModal retroName={retroName} onSelectStyle={handleStyleSelect} onCancel={() => { setShowStyleModal(false); setShowCreateModal(true); }} darkMode={darkMode} />
        )}

        {/* Join modal */}
        {showJoinModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
            <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-8 max-w-md w-full animate-scale-in">
              <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-2">Ingresar a Retrospectiva</h2>
              <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">Ingresá el código de 8 caracteres</p>
              <form onSubmit={handleJoinSubmit}>
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => { setJoinCode(normalizeRoomCode(e.target.value)); setJoinError(''); }}
                  className="w-full px-5 py-4 border-2 border-gray-200 dark:border-gray-600 rounded-2xl focus:ring-2 focus:ring-violet-500 focus:border-violet-500 mb-2 text-center text-2xl sm:text-3xl font-mono tracking-[0.2em] uppercase text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700 transition-all duration-200"
                  placeholder="ABCD2345"
                  autoComplete="off" autoCapitalize="characters" spellCheck={false}
                  autoFocus
                  required
                />
                {joinError && <p className="text-red-500 text-sm mb-4 flex items-center gap-2"><span>⚠️</span>{joinError}</p>}
                <div className="flex gap-3 mt-6">
                  <button type="button" onClick={() => { setShowJoinModal(false); setJoinCode(''); setJoinError(''); }} className="flex-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 py-3 px-4 rounded-2xl font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200">
                    Cancelar
                  </button>
                  <button type="submit" className="flex-1 bg-gradient-to-r from-violet-700 to-violet-600 text-white py-3 px-4 rounded-2xl font-semibold hover:from-violet-600 hover:to-violet-500 transition-all duration-200 shadow-medium">
                    Ingresar
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default RetroHome;
