import { useEffect, useState } from 'react';
import { Check, HandCoins, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import Pantalla from './Pantalla.jsx';
import { conDeuda } from '../lib/grupos.js';
import { colones, escribirMonto, etiquetaDia, leerMonto } from '../lib/formato.js';
import { borrarDeuda, pagarDeuda } from '../lib/api.js';

/** Préstamos pendientes del grupo (los que no se han pagado). */
export const prestamosPendientes = (grupo) => (grupo.deudas || []).filter((d) => !d.pagadoEn);

/** Pantalla completa de préstamos entre los del grupo ("Gadyr me debe ₡5,000"): se pagan cuando sea. */
export default function Prestamos({ grupo, yo, onDatos, avisar, onNueva, onCerrar, actualizar }) {
  const nombreDe = (id) => (id === yo ? 'Tú' : grupo.miembros.find((m) => m.id === id)?.nombre || '—');
  const a = (id) => (id === yo ? 'ti' : nombreDe(id));
  const deudas = grupo.deudas || [];
  const pendientes = deudas.filter((d) => !d.pagadoEn);
  const pagadas = deudas.filter((d) => d.pagadoEn).slice(0, 8);

  const parejas = {};
  for (const d of pendientes) {
    const k = d.deudor + '>' + d.acreedor;
    (parejas[k] ||= { deudor: d.deudor, acreedor: d.acreedor, total: 0, items: [] });
    parejas[k].total += d.monto;
    parejas[k].items.push(d);
  }
  const lista = Object.values(parejas).sort((x, y) => (y.deudor === yo || y.acreedor === yo) - (x.deudor === yo || x.acreedor === yo) || y.total - x.total);
  const frase = (p) => (p.deudor === yo ? `Le debes a ${a(p.acreedor)}` : `${nombreDe(p.deudor)} le debe a ${a(p.acreedor)}`);

  // Se ve al toque; si el servidor falla, vuelve a como estaba.
  async function pagar(d, pagado = true) {
    const deshacer = actualizar((x) => conDeuda(x, d.id, { pagadoEn: pagado ? new Date().toISOString().slice(0, 19) : null }));
    if (pagado) avisar(`Pagado: ${colones(d.monto)}`, 'ok', { texto: 'Deshacer', fn: () => pagar(d, false) });
    try { onDatos(await pagarDeuda(d.id, pagado)); } catch (e) { deshacer(); avisar(e.message, 'error'); }
  }
  async function borrar(d) {
    const deshacer = actualizar((x) => conDeuda(x, d.id, null));
    avisar('Préstamo borrado');
    try { onDatos(await borrarDeuda(d.id)); } catch (e) { deshacer(); avisar(e.message, 'error'); }
  }

  return (
    <Pantalla titulo="Préstamos" subtitulo={pendientes.length ? `${colones(pendientes.reduce((s, d) => s + d.monto, 0))} pendientes` : 'Nadie le debe nada a nadie'} onCerrar={onCerrar}>
      <p className="muted pequeno pantalla-ayuda">Plata que alguien le prestó a otro. Se paga cuando sea y no entra en las cuentas del mes (a menos que la sumes al conciliar).</p>
      {lista.length === 0 && (
        <div className="guias-listo">
          <HandCoins size={34} strokeWidth={1.6} color="#8FB573" />
          <p>No hay préstamos pendientes.</p>
        </div>
      )}
      {lista.map((p) => (
        <section key={p.deudor + p.acreedor} className="tarjeta categorias deuda-pareja">
          <p className="deuda-tit">
            <span className="avatar avatar-debe">{nombreDe(p.deudor).slice(0, 1)}</span>
            <span className="deuda-frase">{frase(p)}</span>
            <span className="num">{colones(p.total)}</span>
          </p>
          <ul className="deben-items">
            {p.items.map((d) => (
              <li key={d.id} className="deben-item">
                <span>{d.motivo || 'Sin descripción'} · <span className="muted">{etiquetaDia(d.creado)}</span></span>
                <span className="num">{colones(d.monto)}</span>
                {(d.creadoPor === yo || d.acreedor === yo) && (
                  <button className="cobro-btn" onClick={() => borrar(d)} aria-label="Borrar préstamo" title="Borrar"><Trash2 size={14} /></button>
                )}
                <button className="cobro-btn ok" onClick={() => pagar(d)} aria-label="Marcar pagado" title="Ya se pagó"><Check size={15} strokeWidth={2.6} /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {pagadas.length > 0 && (
        <>
          <p className="dia-tit">Pagados hace poco</p>
          <ul className="deben-items deudas-pagadas pantalla-lista">
            {pagadas.map((d) => (
              <li key={d.id} className="deben-item">
                <span>{nombreDe(d.deudor)} → {nombreDe(d.acreedor)} · {d.motivo || 'Sin descripción'}</span>
                <span className="num">{colones(d.monto)}</span>
                <button className="cobro-btn" onClick={() => pagar(d, false)} aria-label="Marcar como no pagado" title="No se pagó"><RotateCcw size={14} /></button>
              </li>
            ))}
          </ul>
        </>
      )}
      <button className="btn-primario btn-ancho pantalla-accion" onClick={onNueva}><Plus size={17} strokeWidth={2.4} /> Anotar un préstamo</button>
    </Pantalla>
  );
}

export function NuevaDeuda({ grupo, yo, onGuardar, onCerrar }) {
  const otros = grupo.miembros.filter((m) => m.id !== yo);
  const [deudor, setDeudor] = useState(otros[0]?.id || '');
  const [acreedor, setAcreedor] = useState(yo);
  const [monto, setMonto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onCerrar]);

  function elegirDeudor(id) {
    setDeudor(id);
    if (id === acreedor) setAcreedor(grupo.miembros.find((m) => m.id !== id)?.id);
  }
  function elegirAcreedor(id) {
    setAcreedor(id);
    if (id === deudor) setDeudor(grupo.miembros.find((m) => m.id !== id)?.id);
  }

  async function guardar() {
    const n = leerMonto(monto);
    if (!n) return setError('Escribe el monto');
    setGuardando(true); setError('');
    try { await onGuardar({ deudor, acreedor, monto: n, motivo: motivo.trim() || null }); } catch (e) { setError(e.message); setGuardando(false); }
  }

  const Personas = ({ valor, onElegir }) => (
    <div className="pagadores">
      {grupo.miembros.map((m) => (
        <button key={m.id} type="button" className={'pagador' + (m.id === valor ? ' activo' : '')} onClick={() => onElegir(m.id)}>
          <span className="avatar">{m.nombre.slice(0, 1)}</span>
          <span className="pagador-nombre">{m.id === yo ? 'Yo' : m.nombre}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div className="velo" onClick={onCerrar}>
      <section className="hoja" role="dialog" aria-label="Anotar un préstamo" onClick={(e) => e.stopPropagation()}>
        <header className="guias-cab">
          <h2>Anotar un préstamo</h2>
          <button className="icono cerrar" onClick={onCerrar} aria-label="Cerrar"><X size={22} strokeWidth={2.2} /></button>
        </header>
        <p className="hoja-tit">¿Quién debe?</p>
        <Personas valor={deudor} onElegir={elegirDeudor} />
        <p className="hoja-tit">¿A quién le debe?</p>
        <Personas valor={acreedor} onElegir={elegirAcreedor} />
        <p className="hoja-tit">¿Cuánto y por qué?</p>
        <div className="prog-cuerpo deuda-campos">
          <input className="campo-deuda" value={monto} onChange={(e) => setMonto(escribirMonto(e.target.value))} inputMode="numeric" placeholder="₡0" aria-label="Monto" />
          <input className="campo-deuda" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Descripción" maxLength={120} aria-label="Motivo" />
          {error && <p className="error">{error}</p>}
          <button className="btn-primario btn-ancho" disabled={guardando} onClick={guardar}>
            {guardando ? 'Guardando…' : `${deudor === yo ? 'Le debo' : `${grupo.miembros.find((m) => m.id === deudor)?.nombre} le debe`} ${monto ? '₡' + monto : ''} a ${acreedor === yo ? 'mí' : grupo.miembros.find((m) => m.id === acreedor)?.nombre}`}
          </button>
        </div>
      </section>
    </div>
  );
}
