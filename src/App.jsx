import { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Hub from './Hub';
import RetroApp from './apps/retro/RetroApp';
import PlanApp from './apps/plan/PlanApp';
import DailyApp from './apps/daily/DailyApp';
import SolicitarAcceso from './pages/SolicitarAcceso';

// Apply dark mode before first render to avoid flash
const savedDark = localStorage.getItem('1scrum_darkMode');
if (savedDark === 'true') document.documentElement.classList.add('dark');
else document.documentElement.classList.remove('dark');

function App() {
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('1scrum_darkMode') === 'true');

  const toggleDarkMode = () => {
    setDarkMode(prev => {
      const next = !prev;
      localStorage.setItem('1scrum_darkMode', String(next));
      if (next) document.documentElement.classList.add('dark');
      else document.documentElement.classList.remove('dark');
      return next;
    });
  };

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Hub darkMode={darkMode} toggleDarkMode={toggleDarkMode} />} />
        <Route path="/retro/*" element={<RetroApp darkMode={darkMode} toggleDarkMode={toggleDarkMode} />} />
        <Route path="/plan/*" element={<PlanApp darkMode={darkMode} toggleDarkMode={toggleDarkMode} />} />
        <Route path="/daily/*" element={<DailyApp darkMode={darkMode} toggleDarkMode={toggleDarkMode} />} />
        <Route path="/solicitar" element={<SolicitarAcceso darkMode={darkMode} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
