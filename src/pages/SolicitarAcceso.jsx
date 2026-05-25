import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const API_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3001';

function SolicitarAcceso({ darkMode }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ nombre: '', email: '', empresa: '', motivo: '' });
  const [estado, setEstado] = useState('idle'); // idle | loading | success | error
  const [errorMsg, setErrorMsg] = useState('');

  const handleChange = (e) => setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setEstado('loading');
    setErrorMsg('');

    try {
      const res = await fetch(`${API_URL}/api/solicitudes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || 'Ocurrió un error. Intentá de nuevo.');
        setEstado('error');
        return;
      }

      setEstado('success');
    } catch {
      setErrorMsg('No se pudo conectar con el servidor. Intentá de nuevo.');
      setEstado('error');
    }
  };

  if (estado === 'success') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-10 w-full max-w-md animate-fade-in text-center">
          <div className="text-6xl mb-6">📬</div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-3">
            ¡Solicitud enviada!
          </h1>
          <p className="text-gray-500 dark:text-gray-400 leading-relaxed mb-8">
            Revisaremos tu solicitud y te notificaremos por email cuando sea procesada.
          </p>
          <button
            onClick={() => navigate('/')}
            className="w-full bg-gradient-to-r from-violet-700 to-violet-600 text-white py-3 px-6 rounded-2xl font-semibold hover:from-violet-600 hover:to-violet-500 transition-all duration-200 shadow-medium"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-large p-10 w-full max-w-md animate-fade-in">

        <button
          onClick={() => navigate('/')}
          className="mb-6 flex items-center gap-2 text-sm text-gray-400 dark:text-gray-500 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
        >
          ← Volver a 1Scrum
        </button>

        <div className="text-center mb-8 select-none">
          <div className="w-16 h-16 bg-violet-100 dark:bg-violet-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">✉️</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
            Solicitar acceso
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
            Completá el formulario y te avisamos cuando tu acceso esté listo.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Nombre <span className="text-violet-600">*</span>
            </label>
            <input
              type="text"
              name="nombre"
              value={form.nombre}
              onChange={handleChange}
              required
              placeholder="Tu nombre completo"
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition-all"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Email <span className="text-violet-600">*</span>
            </label>
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              required
              placeholder="tu@email.com"
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition-all"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Empresa / Equipo <span className="text-gray-400 font-normal">(opcional)</span>
            </label>
            <input
              type="text"
              name="empresa"
              value={form.empresa}
              onChange={handleChange}
              placeholder="Nombre de tu empresa o equipo"
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition-all"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              ¿Para qué querés usarlo? <span className="text-gray-400 font-normal">(opcional)</span>
            </label>
            <textarea
              name="motivo"
              value={form.motivo}
              onChange={handleChange}
              rows={3}
              placeholder="Contanos brevemente cómo vas a usar 1Scrum..."
              className="w-full px-4 py-3 rounded-2xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition-all resize-none"
            />
          </div>

          {estado === 'error' && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 rounded-2xl px-4 py-3">
              <p className="text-sm text-red-600 dark:text-red-400">{errorMsg}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={estado === 'loading'}
            className="w-full bg-gradient-to-r from-violet-700 to-violet-600 text-white py-3 px-6 rounded-2xl font-semibold hover:from-violet-600 hover:to-violet-500 transition-all duration-200 shadow-medium disabled:opacity-60 disabled:cursor-not-allowed mt-2"
          >
            {estado === 'loading' ? 'Enviando...' : 'Enviar solicitud'}
          </button>
        </form>

      </div>
    </div>
  );
}

export default SolicitarAcceso;
