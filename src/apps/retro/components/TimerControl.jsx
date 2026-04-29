import { useState } from 'react';

// compact=true → fits inside the header toolbar row
function TimerControl({ socket, roomId, timer, isLeader, compact = false }) {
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

  if (!timer.active) {
    if (showInput) {
      return (
        <div className="flex items-center gap-1.5 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl px-2 py-1">
          <input
            type="number" min="1" max="120" value={duration}
            onChange={(e) => setDuration(parseInt(e.target.value) || 1)}
            className="w-12 text-center text-xs font-bold text-gray-800 dark:text-gray-100 bg-transparent border-none focus:outline-none focus:ring-1 focus:ring-violet-500 rounded"
            autoFocus
          />
          <span className="text-xs text-gray-400">min</span>
          <button onClick={handleStart}
            className="px-2 py-1 bg-green-500 hover:bg-green-600 text-white rounded-lg text-xs font-semibold transition-colors">
            ▶️
          </button>
          <button onClick={() => setShowInput(false)}
            className="px-1.5 py-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs transition-colors">
            ✕
          </button>
        </div>
      );
    }
    return (
      <button onClick={() => setShowInput(true)}
        className="px-3 py-1.5 bg-gray-100 dark:bg-gray-700 hover:bg-violet-50 dark:hover:bg-violet-900/30 text-gray-700 dark:text-gray-200 hover:text-violet-700 dark:hover:text-violet-300 border border-gray-200 dark:border-gray-600 hover:border-violet-300 dark:hover:border-violet-700 rounded-xl text-xs font-semibold transition-all duration-200">
        ⏱️ Timer
      </button>
    );
  }

  // Active timer
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 dark:bg-orange-900/20 border border-orange-200 dark:border-orange-800 rounded-xl">
        <span className="text-sm">⏱️</span>
        <span className="text-sm font-bold text-orange-600 dark:text-orange-400 font-mono">
          {formatTime(timer.remaining)}
        </span>
      </div>
      <button onClick={handleStop}
        className="px-2 py-1.5 bg-red-500 hover:bg-red-600 text-white rounded-xl text-xs font-semibold transition-colors duration-200">
        ⏸️
      </button>
    </div>
  );
}

export default TimerControl;
