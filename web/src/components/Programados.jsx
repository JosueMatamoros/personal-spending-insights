import { useEffect, useState } from 'react';
import { Check, ChevronDown, Copy, Pencil, X } from 'lucide-react';
import { iconoPorNombre } from '../lib/iconos.js';
import { colones, escribirMonto, etiquetaDia, leerMonto } from '../lib/formato.js';
import { editarProgramado, pagarProgramado } from '../lib/api.js';
import { conProgramado } from '../lib/grupos.js';

/** "vence en 3 días", "vence hoy", "venció hace 2 días"… */
export function cuandoVence(p) {
  if (p.pagado) return null;
  if (p.diasFalta === null) return { texto: 'Sin fecha de pago', tono: 'tenue' };
  const d = p.diasFalta;
  if (d < 0) return { texto: `Venció hace ${-d} día${d === -1 ? '' : 's'}`, tono: 'mal' };
  if (d === 0) return { texto: 'Vence hoy', tono: 'mal' };
  if (d === 1) return { texto: 'Vence mañana', tono: 'ojo' };
  if (d <= 3) return { texto: `Vence en ${d} días`, tono: 'ojo' };
  return { texto: `Vence el ${etiquetaDia(p.vence).toLowerCase()}`, tono: 'tenue' };
}

/** Para la tarjeta: solo la fecha, sin "vence" ("Mañana", "Jueves 31 de diciembre", "Atrasado 2 días"). */
export function fechaCorta(p) {
  if (p.diasFalta === null) return { texto: 'Sin fecha de pago', tono: 'tenue' };
  const d = p.diasFalta;
  if (d < 0) return { texto: `Atrasado ${-d} día${d === -1 ? '' : 's'}`, tono: 'mal' };
  if (d === 0) return { texto: 'Hoy', tono: 'mal' };
  if (d === 1) return { texto: 'Mañana', tono: 'ojo' };
  return { texto: etiquetaDia(p.vence), tono: d <= 3 ? 'ojo' : 'tenue' };
}

/** Pagos del mes del grupo: servicios (monto variable) y fijos (alquiler). */
export default function Programados({ grupo, yo, onDatos, onCerrar, actualizar, avisar }) {
  // Solo lo que falta pagar: lo pagado ya está en los gastos del mes.
  const lista = (grupo.programados || []).filter((p) => !p.pagado);
  const [abierto, setAbierto] = useState(() => lista.find((p) => !p.pagado && p.diasFalta !== null && p.diasFalta <= 3)?.id || null);

  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onCerrar]);

  const pendientes = lista.length;
  return (
    <div className="velo" onClick={onCerrar}>
      <section className="hoja hoja-alta" role="dialog" aria-label="Pagos del mes" onClick={(e) => e.stopPropagation()}>
        <header className="guias-cab">
          <div>
            <h2>Pagos del mes</h2>
            <p className="muted pequeno">{pendientes ? `${pendientes} por pagar` : 'Todo pagado este mes'}</p>
          </div>
          <button className="icono cerrar" onClick={onCerrar} aria-label="Cerrar"><X size={22} strokeWidth={2.2} /></button>
        </header>
        {!pendientes && <p className="muted">Ya se pagó todo este mes. Lo pagado está en los gastos.</p>}
        <ul className="guias-lista">
          {lista.map((p) => (
            <Programado key={p.id} p={p} grupo={grupo} yo={yo} abierto={abierto === p.id}
              onAbrir={() => setAbierto(abierto === p.id ? null : p.id)} onDatos={onDatos} actualizar={actualizar} avisar={avisar} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function Programado({ p, grupo, yo, abierto, onAbrir, onDatos, actualizar, avisar }) {
  const I = iconoPorNombre(p.icono);
  const [monto, setMonto] = useState(p.tipo === 'fijo' && p.monto ? escribirMonto(String(p.monto)) : '');
  const [quien, setQuien] = useState(yo);
  const [editando, setEditando] = useState(false);
  const [dia, setDia] = useState(p.dia ? String(p.dia) : '');
  const [fecha, setFecha] = useState(p.unaVez ? p.vence : '');
  const [montoFijo, setMontoFijo] = useState(p.monto ? escribirMonto(String(p.monto)) : '');
  const [numero, setNumero] = useState(p.numeroServicio || '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [copiado, setCopiado] = useState(false);
  const estado = cuandoVence(p);

  async function pagar() {
    const n = leerMonto(monto);
    if (!n) return setError('Escribe el monto');
    // Desaparece de la lista al toque; si el servidor falla, vuelve.
    const nombre = grupo.miembros.find((m) => m.id === quien)?.nombre;
    const deshacer = actualizar((x) => conProgramado(x, grupo.id, p.id, { pagado: { monto: n, usuarioId: quien, quien: nombre } }));
    avisar(`${p.titulo} pagado`);
    try { onDatos(await pagarProgramado(grupo.id, p.id, { monto: n, pagadoPor: quien })); } catch (e) { deshacer(); avisar(`No se pudo marcar: ${e.message}`, 'error'); }
  }

  async function guardar() {
    if (p.unaVez) {
      if (!fecha) return setError('Elige la fecha');
      setGuardando(true); setError('');
      try { onDatos(await editarProgramado(grupo.id, p.id, { fecha, monto: leerMonto(montoFijo) || null })); setEditando(false); } catch (e) { setError(e.message); } finally { setGuardando(false); }
      return;
    }
    const d = dia ? Number(dia) : null;
    if (d !== null && !(d >= 1 && d <= 31)) return setError('El día va del 1 al 31');
    setGuardando(true); setError('');
    try {
      onDatos(await editarProgramado(grupo.id, p.id, { dia: d, numeroServicio: numero.trim() || null, ...(p.tipo === 'fijo' ? { monto: leerMonto(montoFijo) || null } : {}) }));
      setEditando(false);
    } catch (e) { setError(e.message); } finally { setGuardando(false); }
  }

  function copiar() {
    navigator.clipboard?.writeText(p.numeroServicio).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 1500); }).catch(() => {});
  }

  return (
    <li className={'guia tarjeta prog' + (p.pagado ? ' prog-listo' : '')}>
      <button className="prog-cab" onClick={onAbrir} aria-expanded={abierto}>
        <span className="badge" style={{ '--c': p.pagado ? '#8FB573' : '#CDBB5E' }}><I size={20} strokeWidth={2} color={p.pagado ? '#8FB573' : '#CDBB5E'} /></span>
        <span className="guia-txt">
          <strong>{p.titulo}</strong>
          <span className="pequeno muted">
            {p.pagado
              ? `Pagado por ${p.pagado.usuarioId === yo ? 'ti' : p.pagado.quien} · ${colones(p.pagado.monto)}`
              : <span className={'prog-' + estado.tono}>{estado.texto}</span>}
            {p.numeroServicio && <> · N.º {p.numeroServicio}</>}
          </span>
        </span>
        {p.pagado ? <Check size={20} strokeWidth={2.6} color="var(--musgo)" /> : <ChevronDown size={18} color="var(--muted)" className={abierto ? 'girado' : ''} />}
      </button>

      {abierto && !editando && (
        <div className="prog-cuerpo">
          {p.numeroServicio && (
            <button className="meta-pill prog-num" onClick={copiar}>
              <Copy size={14} strokeWidth={2.1} /> {copiado ? 'Copiado' : `Servicio ${p.numeroServicio}`}
            </button>
          )}
          {!p.pagado && (
            <>
              <div className="guia-pago">
                <div className="campos campos-uno">
                  <input value={monto} onChange={(e) => setMonto(escribirMonto(e.target.value))} inputMode="numeric" placeholder={p.tipo === 'fijo' ? '0' : 'Monto del recibo'} aria-label="Monto" />
                </div>
                <label className="selector">
                  <span className="muted pequeno">Pagó</span>
                  <select value={quien} onChange={(e) => setQuien(e.target.value)} disabled={guardando}>
                    {grupo.miembros.map((m) => <option key={m.id} value={m.id}>{m.id === yo ? 'Yo' : m.nombre}</option>)}
                  </select>
                  <ChevronDown size={16} className="selector-flecha" />
                </label>
              </div>
              <button className="btn-primario btn-ancho" disabled={guardando} onClick={pagar}>
                <Check size={17} strokeWidth={2.6} /> {guardando ? 'Guardando…' : 'Marcar pagado'}
              </button>
            </>
          )}
          <button className="btn-link prog-editar" onClick={() => setEditando(true)}><Pencil size={13} /> {p.unaVez ? 'Cambiar fecha o monto' : !p.dia ? (p.tipo === 'fijo' && !p.monto ? 'Poner fecha y monto' : 'Poner la fecha de pago') : p.tipo === 'fijo' ? 'Cambiar fecha o monto' : 'Cambiar fecha o número'}</button>
          {error && <p className="error">{error}</p>}
        </div>
      )}

      {abierto && editando && (
        <div className="prog-cuerpo">
          {p.unaVez ? (
            <label className="prog-campo">
              <span className="pequeno muted">Fecha en que vence (se paga una sola vez)</span>
              <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </label>
          ) : (
            <label className="prog-campo">
              <span className="pequeno muted">Día del mes en que vence (31 = último día)</span>
              <input value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" placeholder="Ej. 15" />
            </label>
          )}
          {p.tipo === 'fijo' && (
            <label className="prog-campo">
              <span className="pequeno muted">Monto fijo</span>
              <input value={montoFijo} onChange={(e) => setMontoFijo(escribirMonto(e.target.value))} inputMode="numeric" placeholder="₡0" />
            </label>
          )}
          {p.tipo === 'servicio' && (
            <label className="prog-campo">
              <span className="pequeno muted">Número de servicio</span>
              <input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Número de servicio" />
            </label>
          )}
          <div className="confirmar-btns">
            <button className="btn-sec" onClick={() => { setEditando(false); setError(''); }}>Cancelar</button>
            <button className="btn-primario" disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          </div>
          {error && <p className="error">{error}</p>}
        </div>
      )}
    </li>
  );
}
