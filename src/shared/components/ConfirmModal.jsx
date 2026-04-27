function ConfirmModal({ isOpen, onClose, onConfirm, title, message }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/60 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-8 max-w-md w-full animate-scale-in">
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">⚠️</span>
          </div>
          <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-3">{title || 'Confirmar acción'}</h2>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">{message || '¿Estás seguro?'}</p>
        </div>
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 py-3 px-4 rounded-2xl font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200">
            Cancelar
          </button>
          <button onClick={onConfirm} className="flex-1 bg-gradient-to-r from-red-500 to-red-600 text-white py-3 px-4 rounded-2xl font-semibold hover:from-red-600 hover:to-red-700 transition-all duration-200 shadow-medium">
            Confirmar
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmModal;
