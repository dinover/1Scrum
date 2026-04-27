import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

// Apply dark mode before React mounts to avoid flash
const savedDarkMode = localStorage.getItem('1scrum_darkMode');
if (savedDarkMode === 'true') document.documentElement.classList.add('dark');
else document.documentElement.classList.remove('dark');

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
