import { useEffect } from 'react';

function Toast({ message, isVisible, onClose, type = 'success' }) {
  useEffect(() => {
    if (isVisible) {
      const timer = setTimeout(onClose, 3000);
      return () => clearTimeout(timer);
    }
  }, [isVisible, onClose]);

  if (!isVisible) return null;

  const isWarning = type === 'warning';
  const isError = type === 'error';
  const colorClass = isError
    ? 'bg-gradient-to-r from-red-500 to-red-600 dark:from-red-600 dark:to-red-700 border-red-400'
    : isWarning
    ? 'bg-gradient-to-r from-yellow-500 to-yellow-600 dark:from-yellow-600 dark:to-yellow-700 border-yellow-400'
    : 'bg-gradient-to-r from-green-500 to-green-600 dark:from-green-600 dark:to-green-700 border-green-400';

  return (
    <div className="fixed top-6 right-6 z-50 animate-slide-in-right">
      <div className={`${colorClass} text-white px-6 py-4 rounded-2xl shadow-large flex items-center gap-3 min-w-[280px] border`}>
        <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center flex-shrink-0">
          {isError ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : isWarning ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          )}
        </div>
        <p className="flex-1 font-semibold">{message}</p>
        <button onClick={onClose} className="text-white/80 hover:text-white transition-colors duration-200 font-bold text-xl leading-none flex-shrink-0">✕</button>
      </div>
    </div>
  );
}

export default Toast;
