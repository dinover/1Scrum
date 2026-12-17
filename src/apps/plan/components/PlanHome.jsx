import { ROOM_CODE_LENGTH, isRoomCode, normalizeRoomCode } from '../../../shared/roomCode';
import { useState } from 'react';

const DECK_OPTIONS = [
  { id: 'fibonacci', label: 'Fibonacci', desc: '0 1 2 3 5 8 13 21…', emoji: '🔢' },
  { id: 'tshirt', label: 'T-Shirt', desc: 'XS S M L XL XXL', emoji: '👕' },
  { id: 'powers', label: 'Potencias de 2', desc: '1 2 4 8 16 32 64', emoji: '⚡' },
];

function PlanHome({ userName, onCreateSession, onJoinSession, socket, darkMode, toggleDarkMode, onGoHub }) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [sessionName, setSessionName] = useState('');
  const [selectedDeck, setSelectedDeck] = useState('fibonacci');
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState('');

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    if (sessionName.trim()) { onCreateSession(sessionName.trim(), selectedDeck); setShowCreateModal(false); setSessionName(''); }
  };

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    const code = normalizeRoomCode(joinCode);
    if (isRoomCode(code)) {
      const ok = await onJoinSession(code);
      if (ok === 'rate-limited') setJoinError('Demasiados intentos. Esperá un minuto y probá de nuevo.');
      else if (!ok) setJoinError('Sesión no encontrada');
      else setJoinError('');
    } else setJoinError(`El código tiene ${ROOM_CODE_LENGTH} caracteres`);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-10 w-full max-w-md animate-fade-in">
        <button onClick={onGoHub} className="mb-6 flex items-center gap-2 text-sm text-gray-400 dark:text-gray-500 hover:text-teal-600 dark:hover:text-teal-400 transition-colors">
          ← Volver a 1Scrum
        </button>

        <div className="text-center mb-10 select-none">
        <div className="mb-6 flex flex-col items-center">
          <img
            src={darkMode ? '/1PlanInverted.png' : '/1Plan.png'}
            alt="1Plan logo"
            className="select-none pointer-events-none logo-glow-teal"
            style={{ width: '40%' }}
            />
            <div className="w-20 h-1 bg-gradient-to-r from-teal-600 to-cyan-600 mx-auto rounded-full mt-3" />
            </div>
          <p className="text-xl font-medium text-gray-700 dark:text-gray-200 select-none">
            Hola <span className="font-semibold text-teal-600 dark:text-teal-400">{userName}</span>!
          </p>
          <p className="text-gray-500 dark:text-gray-400 mt-1 select-none text-sm">¿Qué haremos hoy?</p>
        </div>

        <div className="space-y-3">
          <button onClick={() => setShowCreateModal(true)} className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 text-white py-4 rounded-2xl font-semibold text-lg hover:from-teal-500 hover:to-cyan-500 transition-all duration-200 shadow-medium hover:shadow-large transform hover:-translate-y-0.5">
            ✨ Crear Sesión
          </button>
          <button onClick={() => setShowJoinModal(true)} className="w-full bg-white dark:bg-gray-700 border-2 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 py-4 rounded-2xl font-semibold text-lg hover:border-teal-300 dark:hover:border-teal-600 hover:bg-teal-50 dark:hover:bg-teal-900/30 transition-all duration-200 shadow-soft hover:shadow-medium transform hover:-translate-y-0.5">
            🚪 Unirse a Sesión
          </button>
        </div>

        {/* Create Modal */}
        {showCreateModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
            <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-8 max-w-md w-full animate-scale-in">
              <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-2">Nueva Sesión</h2>
              <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">Configurá tu Planning Poker</p>
              <form onSubmit={handleCreateSubmit}>
                <input type="text" value={sessionName} onChange={(e) => setSessionName(e.target.value)}
                  className="w-full px-5 py-4 border-2 border-gray-200 dark:border-gray-600 rounded-2xl focus:ring-2 focus:ring-teal-500 focus:border-teal-500 mb-6 text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700 placeholder-gray-400 transition-all duration-200"
                  placeholder="Nombre de la sesión (ej: Sprint 14)" autoFocus required />

                <p className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-3">Tipo de mazo:</p>
                <div className="space-y-2 mb-6">
                  {DECK_OPTIONS.map(opt => (
                    <button key={opt.id} type="button" onClick={() => setSelectedDeck(opt.id)}
                      className={`w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition-all duration-200 text-left ${selectedDeck === opt.id ? 'border-teal-500 bg-teal-50 dark:bg-teal-900/20' : 'border-gray-200 dark:border-gray-600 hover:border-teal-300 dark:hover:border-teal-700'}`}>
                      <span className="text-2xl">{opt.emoji}</span>
                      <div>
                        <p className="font-semibold text-gray-800 dark:text-gray-100">{opt.label}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{opt.desc}</p>
                      </div>
                      {selectedDeck === opt.id && <span className="ml-auto text-teal-600 dark:text-teal-400 font-bold">✓</span>}
                    </button>
                  ))}
                </div>

                <div className="flex gap-3">
                  <button type="button" onClick={() => { setShowCreateModal(false); setSessionName(''); }} className="flex-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 py-3 px-4 rounded-2xl font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200">Cancelar</button>
                  <button type="submit" className="flex-1 bg-gradient-to-r from-teal-600 to-cyan-600 text-white py-3 px-4 rounded-2xl font-semibold hover:from-teal-500 hover:to-cyan-500 transition-all duration-200 shadow-medium">Crear</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Join Modal */}
        {showJoinModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
            <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-8 max-w-md w-full animate-scale-in">
              <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-2">Unirse a Sesión</h2>
              <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">Ingresá el código de 8 caracteres</p>
              <form onSubmit={handleJoinSubmit}>
                <input type="text" value={joinCode} onChange={(e) => { setJoinCode(normalizeRoomCode(e.target.value)); setJoinError(''); }}
                  className="w-full px-5 py-4 border-2 border-gray-200 dark:border-gray-600 rounded-2xl focus:ring-2 focus:ring-teal-500 focus:border-teal-500 mb-2 text-center text-2xl sm:text-3xl font-mono tracking-[0.2em] uppercase text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700 transition-all duration-200"
                  placeholder="ABCD2345" autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus required />
                {joinError && <p className="text-red-500 text-sm mb-4 flex items-center gap-2"><span>⚠️</span>{joinError}</p>}
                <div className="flex gap-3 mt-6">
                  <button type="button" onClick={() => { setShowJoinModal(false); setJoinCode(''); setJoinError(''); }} className="flex-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 py-3 px-4 rounded-2xl font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200">Cancelar</button>
                  <button type="submit" className="flex-1 bg-gradient-to-r from-teal-600 to-cyan-600 text-white py-3 px-4 rounded-2xl font-semibold hover:from-teal-500 hover:to-cyan-500 transition-all duration-200 shadow-medium">Unirse</button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default PlanHome;
