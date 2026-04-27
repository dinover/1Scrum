import { useState } from 'react';

function TimerControl({ socket, roomId, timer, isLeader }) {
  const [duration, setDuration] = useState(5);
  const [showInput, setShowInput] = useState(false);

  if (!isLeader) return null;

  const handleStart = () => {
    if (duration > 0) { socket.emit('start-timer', { roomId, duration }); setShowInput(false); }
  };

  const handleStop = () => socket.emit('stop-timer', { roomId });

  const formatTime = (ms) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex items-center gap-2 min-w-fit">
      {!timer.active ? (
        showInput ? (
          <div className="flex items-center gap-2 bg-white dark:bg-gray-800 rounded-2xl px-4 py-2 shadow-soft border border-gray-200 dark:border-gray-700">
            <input type="number" min="1" max="120" value={duration} onChange={(e) => setDuration(parseInt(e.target.value) || 1)}
              className="w-16 px-3 py-2 border-2 border-gray-200 dark:border-gray-600 rounded-xl focus:ring-2 focus:ring-violet-500 text-center font-semibold text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700"
              autoFocus />
            <span className="text-sm text-gray-600 dark:text-gray-300 font-medium">min</span>
            <button onClick={handleStart} className="px-4 py-2 bg-gradient-to-r from-green-500 to-green-600 text-white rounded-xl hover:from-green-600 hover:to-green-700 transition-all duration-200 font-semibold shadow-soft text-sm">▶️ Iniciar</button>
            <button onClick={() => setShowInput(false)} className="px-3 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200 text-sm font-semibold">✕</button>
          </div>
        ) : (
          <button onClick={() => setShowInput(true)} className="px-5 py-2.5 bg-gradient-to-r from-violet-700 to-violet-600 text-white rounded-2xl hover:from-violet-600 hover:to-violet-500 transition-all duration-200 font-semibold shadow-soft hover:shadow-medium transform hover:-translate-y-0.5">
            ⏱️ Timer
          </button>
        )
      ) : (
        <>
          <button onClick={handleStop} className="px-5 py-2.5 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-2xl hover:from-red-600 hover:to-red-700 transition-all duration-200 font-semibold shadow-soft">⏸️ Detener</button>
          <div className="px-4 py-2 bg-gradient-to-r from-yellow-50 to-orange-50 dark:from-yellow-900/30 dark:to-orange-900/30 rounded-2xl border border-yellow-200 dark:border-yellow-800 shadow-soft">
            <div className="flex items-center gap-2">
              <span className="text-xl">⏱️</span>
              <div>
                <p className="text-xs text-gray-600 dark:text-gray-400 font-medium uppercase tracking-wide leading-none">Tiempo</p>
                <p className="text-lg font-bold bg-gradient-to-r from-orange-600 to-red-600 dark:from-orange-400 dark:to-red-400 bg-clip-text text-transparent leading-none">{formatTime(timer.remaining)}</p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default TimerControl;
