import { useNavigate } from 'react-router-dom';

const APPS = [
  {
    key: 'retro',
    path: '/retro',
    name: '1Retro',
    tagline: 'Retrospectivas ágiles',
    description: 'Organizá notas en columnas colaborativas con votación en tiempo real.',
    logo: { light: '/logo.png', dark: '/logoInverted.png', size: [1280, 1280], crop: [345, 172, 931, 884], height: 76 },
    badge: 'from-violet-600 to-purple-600',
    cardLight: 'bg-violet-50 border-violet-200 hover:border-violet-400 hover:bg-violet-100',
    cardDark:  'dark:bg-violet-950/60 dark:border-violet-600 dark:hover:border-violet-400 dark:hover:bg-violet-900/80',
    available: true,
  },
  {
    key: 'plan',
    path: '/plan',
    name: '1Plan',
    tagline: 'Planning Poker',
    description: 'Estimá user stories con tu equipo usando cartas. Fibonacci, T-shirt o potencias de 2.',
    logo: { light: '/1Plan.png', dark: '/1PlanInverted.png', size: [502, 502], crop: [15, 50, 491, 340], height: 60 },
    badge: 'from-teal-600 to-cyan-600',
    cardLight: 'bg-teal-50 border-teal-200 hover:border-teal-400 hover:bg-teal-100',
    cardDark:  'dark:bg-teal-950/60 dark:border-teal-600 dark:hover:border-teal-400 dark:hover:bg-teal-900/80',
    available: true,
  },
  {
    key: 'daily',
    path: '/daily',
    name: '1Daily',
    tagline: 'Daily Standup',
    description: 'Estructurá tu daily de 15 minutos con timer por participante y registro de impedimentos.',
    logo: { light: '/1Daily.png', dark: '/1DailyInverted.png', size: [655, 655], crop: [134, 26, 522, 422], height: 76 },
    badge: 'from-amber-500 to-orange-500',
    cardLight: 'bg-amber-50 border-amber-200 hover:border-amber-400 hover:bg-amber-100',
    cardDark:  'dark:bg-amber-950/60 dark:border-amber-600 dark:hover:border-amber-400 dark:hover:bg-amber-900/80',
    available: true,
  },
];

// Muestra solo el símbolo del logo (sin el wordmark, que ya está en la etiqueta de la card):
// recorta el PNG a `crop` = [x0, y0, x1, y1] en píxeles de la imagen y lo escala a `height`.
function AppSymbol({ logo, darkMode, alt }) {
  const [W, H] = logo.size;
  const [x0, y0, x1, y1] = logo.crop;
  const scale = logo.height / (y1 - y0);
  return (
    <div
      className="relative overflow-hidden select-none"
      style={{ width: Math.round((x1 - x0) * scale), height: logo.height }}
    >
      <img
        src={darkMode ? logo.dark : logo.light}
        alt={alt}
        draggable="false"
        className="absolute pointer-events-none"
        style={{ width: W * scale, height: H * scale, left: -x0 * scale, top: -y0 * scale, maxWidth: 'none' }}
      />
    </div>
  );
}

function Hub({ darkMode, toggleDarkMode }) {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6">

      {/* Header */}
      <div className="text-center mb-12 select-none">
        <button
          onClick={toggleDarkMode}
          className="transition-transform duration-300 hover:scale-105 active:scale-95"
          title="Alternar modo oscuro"
        >
          <img
            src={darkMode ? '/1Scrum.png' : '/1Scrum.png'}
            alt="1Scrum logo"
            className={`h-80 md:h-65 lg:h-65 w-auto mx-auto block drop-shadow-lg transition duration-300 ${
              darkMode ? 'drop-shadow-[0_0_18px_rgba(255,255,255,0.35)]' : ''
            }`}
            style={{ maxWidth: '450px' }}
          />
        </button>
        <p className="text-white/70 text-lg">Tu kit ágil, gratis y sin registro</p>
        <p className="text-white/40 text-sm mt-1">
          {darkMode ? '🌙 Modo oscuro' : '☀️ Modo claro'} — click en el logo para cambiar
        </p>
      </div>

      {/* App cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 w-full max-w-4xl">
        {APPS.map((app) => (
          <button
            key={app.key}
            onClick={() => app.available && navigate(app.path)}
            disabled={!app.available}
            className={`
              relative text-left p-6 rounded-3xl border-2 transition-all duration-200
              ${app.cardLight} ${app.cardDark}
              ${app.available
                ? 'hover:shadow-large hover:-translate-y-1 cursor-pointer'
                : 'opacity-50 cursor-not-allowed'
              }
            `}
          >
            {!app.available && (
              <span className="absolute top-4 right-4 text-xs font-semibold px-2 py-1 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                Próximamente
              </span>
            )}
            <div className="h-20 mb-4 flex items-center">
              <AppSymbol logo={app.logo} darkMode={darkMode} alt={`${app.name} logo`} />
            </div>
            <div className={`inline-block text-xs font-bold px-3 py-1 rounded-full bg-gradient-to-r ${app.badge} text-white mb-3 shadow-soft`}>
              {app.name}
            </div>
            <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">{app.tagline}</h2>
            <p className="text-sm text-gray-500 dark:text-gray-300 leading-relaxed">{app.description}</p>
          </button>
        ))}
      </div>

      <p className="mt-10 text-white/40 text-sm select-none">
        Sin costos · Sin registro ·{' '}
        <a
          href="https://github.com/dinover/1Scrum"
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-white/30 underline-offset-4 hover:text-white/80 hover:decoration-white/60 transition-colors"
        >
          Código abierto
        </a>
      </p>
    </div>
  );
}

export default Hub;
