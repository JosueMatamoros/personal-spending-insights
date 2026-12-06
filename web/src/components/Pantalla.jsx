import { useEffect } from 'react';
import { ChevronLeft } from 'lucide-react';

/** Pantalla completa encima de la app, con flecha para volver. */
export default function Pantalla({ titulo, subtitulo, onCerrar, children }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onCerrar]);
  return (
    <div className="velo pantalla-velo">
      <section className="pantalla" role="dialog" aria-label={titulo}>
        <header className="pantalla-cab">
          <button className="icono" onClick={onCerrar} aria-label="Volver"><ChevronLeft size={24} /></button>
          <div>
            <h1>{titulo}</h1>
            {subtitulo && <p className="muted pequeno">{subtitulo}</p>}
          </div>
        </header>
        {children}
      </section>
    </div>
  );
}
