import { useState } from 'react';

function NameModal({ onContinue, appLabel = '' }) {
  const [name, setName] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (name.trim()) onContinue(name.trim());
  };

  return (
    <div className="fixed inset-0 bg-black/60 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-8 max-w-md w-full animate-scale-in">
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-violet-100 dark:bg-violet-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">👋</span>
          </div>
          <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-2">¿Cuál es tu nombre?</h2>
          <p className="text-gray-500 dark:text-gray-400 text-sm">
            Para identificarte en {appLabel || 'la sesión'}
          </p>
        </div>
        <form onSubmit={handleSubmit}>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-5 py-4 border-2 border-gray-200 dark:border-gray-600 rounded-2xl focus:ring-2 focus:ring-violet-500 focus:border-violet-500 mb-6 text-gray-800 dark:text-gray-100 bg-white dark:bg-gray-700 placeholder-gray-400 dark:placeholder-gray-500 transition-all duration-200"
            placeholder="Tu nombre"
            autoFocus
            required
          />
          <button type="submit" className="w-full bg-gradient-to-r from-violet-700 to-violet-600 text-white py-4 px-4 rounded-2xl font-semibold hover:from-violet-600 hover:to-violet-500 transition-all duration-200 shadow-medium">
            Continuar
          </button>
        </form>
      </div>
    </div>
  );
}

export default NameModal;
