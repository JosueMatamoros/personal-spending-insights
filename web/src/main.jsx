import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './lib/instalar.js'; // escucha beforeinstallprompt desde el arranque (Android)
import '@fontsource-variable/manrope';
import './index.css';
import App from './App.jsx';

// Busca versiones nuevas al abrir la app y cada vez que vuelve a primer plano
// (en iPhone la app instalada no se actualiza sola si queda abierta en segundo plano).
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const revisar = () => { if (!document.hidden) reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', revisar);
    setInterval(revisar, 30 * 60 * 1000);
  },
});

// Mientras haya un panel inferior (.velo) abierto, el contenido de atrás no
// se mueve. En iPhone overflow:hidden no alcanza: se fija el body y se
// devuelve a la misma posición al cerrar.
let scrollGuardado = null;
function bloquearFondo() {
  const abierto = Boolean(document.querySelector('.velo'));
  const b = document.body;
  if (abierto && scrollGuardado === null) {
    scrollGuardado = window.scrollY;
    Object.assign(b.style, { position: 'fixed', top: `-${scrollGuardado}px`, left: '0', right: '0', width: '100%' });
  } else if (!abierto && scrollGuardado !== null) {
    const y = scrollGuardado;
    scrollGuardado = null;
    Object.assign(b.style, { position: '', top: '', left: '', right: '', width: '' });
    window.scrollTo(0, y);
  }
}
new MutationObserver(bloquearFondo).observe(document.getElementById('root'), { childList: true, subtree: true });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
