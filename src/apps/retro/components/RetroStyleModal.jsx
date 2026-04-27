import { RETRO_STYLES } from '../../../shared/config/retroStyles';

function RetroStyleModal({ retroName, onSelectStyle, onCancel, darkMode }) {
  const styles = Object.values(RETRO_STYLES);
  return (
    <div className="fixed inset-0 bg-black/60 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-8 max-w-4xl w-full animate-scale-in max-h-[90vh] overflow-y-auto">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-100 mb-2">Seleccioná un Estilo</h2>
        <p className="text-gray-500 dark:text-gray-400 text-sm mb-2">
          Retrospectiva: <span className="font-semibold text-violet-700 dark:text-violet-400">{retroName}</span>
        </p>
        <p className="text-gray-500 dark:text-gray-400 text-sm mb-8">Elegí el formato que mejor se adapte a tu equipo</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {styles.map((style) => (
            <button
              key={style.id}
              onClick={() => onSelectStyle(style.id)}
              className={`p-6 rounded-2xl border-2 transition-all duration-200 text-left hover:shadow-large transform hover:-translate-y-1 ${
                style.color === 'violet' ? 'border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-900/20 hover:border-violet-300 dark:hover:border-violet-700'
                : style.color === 'blue' ? 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 hover:border-blue-300 dark:hover:border-blue-700'
                : style.color === 'red' ? 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 hover:border-red-300 dark:hover:border-red-700'
                : 'border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-900/20 hover:border-teal-300 dark:hover:border-teal-700'
              }`}
            >
              <div className="flex items-start gap-4">
                <div className="text-4xl flex-shrink-0">{style.emoji}</div>
                <div className="flex-1">
                  <h3 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-1">{style.name}</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{style.description}</p>
                  <div className="flex flex-wrap gap-2">
                    {style.columns.map((col) => (
                      <span key={col.id} className="px-3 py-1 bg-white dark:bg-gray-700 rounded-lg text-xs font-medium text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-600">
                        {col.emoji} {col.title}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
        <button onClick={onCancel} className="w-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 py-3 px-4 rounded-2xl font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition-all duration-200">
          Cancelar
        </button>
      </div>
    </div>
  );
}

export default RetroStyleModal;
