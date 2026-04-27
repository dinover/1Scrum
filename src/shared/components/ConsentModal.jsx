function ConsentModal({ onAccept, onReject }) {
  return (
    <div className="fixed inset-0 bg-black/60 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-8 max-w-md w-full animate-scale-in">
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-violet-100 dark:bg-violet-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">🍪</span>
          </div>
          <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-3">Consentimiento de Cookies</h2>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
            Esta aplicación utiliza el almacenamiento local de tu navegador para guardar tu nombre y preferencias. No guardamos nada en nuestro servidor.
            <span className="text-sm text-gray-500 dark:text-gray-400 mt-2 block">¿Deseas continuar?</span>
          </p>
        </div>
        <div className="flex gap-3">
          <button onClick={onReject} className="flex-1 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 py-3 px-4 rounded-2xl font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200">
            Rechazar
          </button>
          <button onClick={onAccept} className="flex-1 bg-gradient-to-r from-violet-700 to-violet-600 text-white py-3 px-4 rounded-2xl font-semibold hover:from-violet-600 hover:to-violet-500 transition-all duration-200 shadow-medium">
            Aceptar
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConsentModal;
