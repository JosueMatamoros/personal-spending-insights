import { useEffect, useState } from 'react';
import { Check, ChevronDown, HandCoins, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { colones, escribirMonto, etiquetaDia, leerMonto } from '../lib/formato.js';
import { borrarDeuda, pagarDeuda } from '../lib/api.js';

/**
 * Deudas entre los del grupo ("Gadyr me debe ₡5,000"). Se pagan cuando sea,
 * no esperan al fin de mes y no entran en las cuentas del mes.
 */
export default function Deudas({ grupo, yo, onDatos, avisar, onNueva }) {
  const [abierto, setAbierto] = useState(false);
  const nombreDe = (id) => (id === yo ? 'Tú' : grupo.miembros.find((m) => m.id === id)?.nombre || '—');
  const a = (id) => (id === yo ? 'ti' : nombreDe(id));
  const deudas = grupo.deudas || [];
  const pendientes = deudas.filter((d) => !d.pagadoEn);
  const pagadas = deudas.filter((d) => d.pagadoEn).slice(0, 5);

  // Resumen por pareja (quién le debe a quién en total)
  const parejas = {};
  for (const d of pendientes) {
    const k = d.deudor + '>' + d.acreedor;
    (parejas[k] ||= { deudor: d.deudor, acreedor: d.acreedor, total: 0, items: [] });
    parejas[k].total += d.monto;
    parejas[k].items.push(d);
  }
  const lista = Object.values(parejas).sort((x, y) => (y.deudor === yo || y.acreedor === yo) - (x.deudor === yo || x.acreedor === yo) || y.total - x.total);
  const frase = (p) => `${nombreDe(p.deudor)} ${p.deudor === yo ? 'le debes' : 'le debe'} a ${a(p.acreedor)}`.replace(/^Tú le debes a/, 'Le debes a');
  const resumen = lista.length
    ? `${frase(lista[0])} ${colones(lista[0].total)}${lista.length > 1 ? ` · ${lista.length - 1} más` : ''}`
    : 'Nadie le debe nada a nadie';

  async function pagar(d, pagado = true) {
    try {
      onDatos(await pagarDeuda(d.id, pagado));
      if (pagado) avisar(`Pagada: ${colones(d.monto)}`, 'ok', { texto: 'Deshacer', fn: () => pagar(d, false) });
    } catch (e) { avisar(e.message, 'error'); }
  }
  async function borrar(d) {
    try { onDatos(await borrarDeuda(d.id)); avisar('Préstamo borrado'); } catch (e) { avisar(e.message, 'error'); }
  }

  return (
    <section className="tarjeta categorias cuentas">
      <button className="cuentas-cab" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>
        <HandCoins size={20} strokeWidth={2} color={pendientes.length ? '#D9B24C' : '#8FB573'} />
        <span>
          <strong>Préstamos{pendientes.length ? ` · ${colones(pendientes.reduce((s, d) => s + d.monto, 0))}` : ''}</strong>
          <span className="pequeno muted">{resumen}</span>
        </span>
        <ChevronDown size={18} color="var(--muted)" className={abierto ? 'girado' : ''} />
      </button>

      {abierto && (
        <div className="deudas-cuerpo">
          {lista.map((p) => (
            <div key={p.deudor + p.acreedor} className="deuda-pareja">
              <p className="deuda-tit">
                <span className="avatar avatar-debe">{nombreDe(p.deudor).slice(0, 1)}</span>
                <span className="deuda-frase">{frase(p)}</span>
                <span className="num">{colones(p.total)}</span>
              </p>
              <ul className="deben-items">
                {p.items.map((d) => (
                  <li key={d.id} className="deben-item">
                    <span>{d.motivo || 'Sin detalle'} · <span className="muted">{etiquetaDia(d.creado)}</span></span>
                    <span className="num">{colones(d.monto)}</span>
                    {(d.creadoPor === yo || d.acreedor === yo) && (
                      <button className="cobro-btn" onClick={() => borrar(d)} aria-label="Borrar deuda" title="Borrar"><Trash2 size={14} /></button>
                    )}
                    <button className="cobro-btn ok" onClick={() => pagar(d)} aria-label="Marcar pagada" title="Ya se pagó"><Check size={15} strokeWidth={2.6} /></button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {pagadas.length > 0 && (
            <>
              <p className="dia-tit">Pagadas hace poco</p>
              <ul className="deben-items deudas-pagadas">
                {pagadas.map((d) => (
                  <li key={d.id} className="deben-item">
                    <span>{nombreDe(d.deudor)} → {nombreDe(d.acreedor)} · {d.motivo || 'Sin detalle'}</span>
                    <span className="num">{colones(d.monto)}</span>
                    <button className="cobro-btn" onClick={() => pagar(d, false)} aria-label="Marcar como no pagada" title="No se pagó"><RotateCcw size={14} /></button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button className="btn-sec btn-ancho" onClick={onNueva}><Plus size={17} strokeWidth={2.4} /> Anotar un préstamo</button>
        </div>
      )}

    </section>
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
          <input className="campo-deuda" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. Uber del sábado (opcional)" maxLength={120} aria-label="Motivo" />
          {error && <p className="error">{error}</p>}
          <button className="btn-primario btn-ancho" disabled={guardando} onClick={guardar}>
            {guardando ? 'Guardando…' : `${deudor === yo ? 'Le debo' : `${grupo.miembros.find((m) => m.id === deudor)?.nombre} le debe`} ${monto ? '₡' + monto : ''} a ${acreedor === yo ? 'mí' : grupo.miembros.find((m) => m.id === acreedor)?.nombre}`}
          </button>
        </div>
      </section>
    </div>
  );
}
