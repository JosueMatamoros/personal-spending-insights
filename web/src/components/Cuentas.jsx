import { useState } from 'react';
import Pantalla from './Pantalla.jsx';
import { colones } from '../lib/formato.js';

/**
 * Cuentas del mes de un grupo: cuánto puso cada quien, cuánto le tocaba según
 * el reparto de cada categoría (ej. Servicios 50/25/25; el resto partes iguales)
 * y quién le paga a quién para quedar parejos.
 */
export function calcularCuentas(grupo, movimientos) {
  const ids = grupo.miembros.map((m) => m.id);
  const reparto = Object.fromEntries((grupo.categorias || []).map((c) => [c.id, c.reparto]));
  const puso = Object.fromEntries(ids.map((id) => [id, 0]));
  const toca = Object.fromEntries(ids.map((id) => [id, 0]));
  for (const g of movimientos) {
    if (g.caja || !(g.usuarioId in puso)) continue;
    puso[g.usuarioId] += g.monto;
    const r = reparto[g.categoriaId];
    const total = r ? ids.reduce((s, id) => s + (Number(r[id]) || 0), 0) : 0;
    for (const id of ids) toca[id] += total > 0 ? g.monto * (Number(r[id]) || 0) / total : g.monto / ids.length;
  }
  const personas = grupo.miembros.map((m) => ({ ...m, puso: puso[m.id], toca: toca[m.id], saldo: puso[m.id] - toca[m.id] }));
  // Pocas transferencias: el que más debe le paga al que más puso de más.
  const deben = personas.filter((p) => p.saldo < -0.5).map((p) => ({ ...p, falta: -p.saldo })).sort((a, b) => b.falta - a.falta);
  const reciben = personas.filter((p) => p.saldo > 0.5).map((p) => ({ ...p, falta: p.saldo })).sort((a, b) => b.falta - a.falta);
  const pagos = [];
  let i = 0, j = 0;
  while (i < deben.length && j < reciben.length) {
    const x = Math.min(deben[i].falta, reciben[j].falta);
    if (x >= 1) pagos.push({ de: deben[i], a: reciben[j], monto: x });
    deben[i].falta -= x; reciben[j].falta -= x;
    if (deben[i].falta < 1) i++;
    if (reciben[j].falta < 1) j++;
  }
  return { personas, pagos };
}

/**
 * Junta, pareja por pareja, lo que sale de las cuentas del mes con los
 * préstamos pendientes: "Gadyr te tenía que pagar ₡6,400 pero tú le debías
 * ₡5,000 → te paga ₡1,400".
 */
export function conciliar(pagos, prestamos) {
  const par = {};
  const k = (x, y) => [x, y].sort().join('|');
  const sumar = (de, a, monto, tipo) => {
    const key = k(de, a);
    const p = (par[key] ||= { x: [de, a].sort()[0], y: [de, a].sort()[1], neto: 0, cuentas: [], prestamos: [] });
    const signo = de === p.x ? 1 : -1; // positivo: x le paga a y
    p.neto += signo * monto;
    p[tipo].push({ de, a, monto });
  };
  for (const t of pagos) sumar(t.de.id, t.a.id, t.monto, 'cuentas');
  for (const d of prestamos) sumar(d.deudor, d.acreedor, d.monto, 'prestamos');
  return Object.values(par).map((p) => ({
    ...p, de: p.neto >= 0 ? p.x : p.y, a: p.neto >= 0 ? p.y : p.x, monto: Math.abs(p.neto),
  }));
}

export default function Cuentas({ grupo, movimientos, prestamos, yo, mesNombre, onCerrar }) {
  const [conPrestamos, setConPrestamos] = useState(false);
  const { personas, pagos } = calcularCuentas(grupo, movimientos);
  const persona = (id) => grupo.miembros.find((m) => m.id === id) || { id, nombre: '—' };
  const nombre = (id) => (id === yo ? 'Tú' : persona(id).nombre);
  const total = movimientos.reduce((s, g) => s + (g.caja ? 0 : g.monto), 0);
  const finales = conPrestamos
    ? conciliar(pagos, prestamos).filter((p) => p.monto >= 1)
    : pagos.map((t) => ({ de: t.de.id, a: t.a.id, monto: t.monto, cuentas: [], prestamos: [] }));

  // Categorías con reparto propio (ej. Servicios 50/25/25)
  const conReparto = (grupo.categorias || []).filter((c) => c.reparto).map((c) => {
    const movs = movimientos.filter((g) => g.categoriaId === c.id && !g.caja);
    const t = movs.reduce((s, g) => s + g.monto, 0);
    const suma = grupo.miembros.reduce((s, m) => s + (Number(c.reparto[m.id]) || 0), 0) || 1;
    return {
      ...c, total: t,
      filas: grupo.miembros.map((m) => ({
        id: m.id, pct: Math.round(((Number(c.reparto[m.id]) || 0) / suma) * 100),
        toca: t * (Number(c.reparto[m.id]) || 0) / suma,
        puso: movs.filter((g) => g.usuarioId === m.id).reduce((s, g) => s + g.monto, 0),
      })),
    };
  });

  // "Por las cuentas Gadyr te tenía que pagar ₡7,325. En préstamos tú le debías ₡5,000 y Gadyr te debía ₡3,500."
  const debia = (de, para, monto) => (de === yo ? `tú le debías ${colones(monto)} a ${persona(para).nombre}` : `${nombre(de)} ${para === yo ? 'te debía' : `le debía a ${persona(para).nombre}`} ${colones(monto)}`);
  const explicar = (p) => {
    const frases = [];
    for (const c of p.cuentas) {
      frases.push(`Por las cuentas ${c.de === yo ? `tú le tenías que pagar ${colones(c.monto)} a ${persona(c.a).nombre}` : `${nombre(c.de)} ${c.a === yo ? 'te tenía que pagar' : `le tenía que pagar a ${persona(c.a).nombre}`} ${colones(c.monto)}`}.`);
    }
    const porPar = {};
    for (const d of p.prestamos) porPar[d.de + d.a] = { ...d, monto: (porPar[d.de + d.a]?.monto || 0) + d.monto };
    const pres = Object.values(porPar).map((d) => debia(d.de, d.a, d.monto));
    if (pres.length) frases.push(`En préstamos ${pres.join(' y ')}.`);
    if (p.cuentas.length + Object.keys(porPar).length < 2) return null;
    return frases.join(' ');
  };

  return (
    <Pantalla titulo={`Cuentas de ${mesNombre}`} subtitulo={`${colones(total)} gastados entre ${grupo.miembros.length}`} onCerrar={onCerrar}>
      <section className="tarjeta categorias">
        <h2>Cuánto puso cada uno</h2>
        <ul className="cuentas-lista">
          {personas.map((p) => (
            <li key={p.id} className="cuentas-fila">
              <span className="avatar">{p.nombre.slice(0, 1)}</span>
              <span className="cuentas-txt">
                <strong>{nombre(p.id)}</strong>
                <span className="pequeno muted">Puso {colones(p.puso)} · le toca {colones(p.toca)}</span>
              </span>
              <span className={'num cuentas-saldo ' + (p.saldo > 0.5 ? 'baja' : p.saldo < -0.5 ? 'sube' : '')}>
                {Math.abs(p.saldo) < 1 ? 'Parejo' : (p.saldo > 0 ? '+' : '−') + colones(Math.abs(p.saldo))}
              </span>
            </li>
          ))}
        </ul>
        <p className="muted pequeno">+ puso de más · − le falta poner</p>
      </section>

      <section className="tarjeta categorias">
        <div className="cuentas-tit">
          <h2>Quién le paga a quién</h2>
        </div>
        <div className="ajuste conciliar">
          <div>
            <p className="ajuste-nombre">Sumar los préstamos</p>
            <p className="muted pequeno">{prestamos.length ? `Junta los ${colones(prestamos.reduce((s, d) => s + d.monto, 0))} en préstamos pendientes y paga solo la diferencia` : 'No hay préstamos pendientes'}</p>
          </div>
          <button role="switch" aria-checked={conPrestamos} className={'switch' + (conPrestamos ? ' on' : '')} disabled={!prestamos.length} onClick={() => setConPrestamos(!conPrestamos)}>
            <span />
          </button>
        </div>
        {finales.length === 0 ? (
          <p className="muted">Están parejos: nadie le debe nada a nadie.</p>
        ) : (
          <ul className="transferencias">
            {finales.map((x) => {
              const exp = conPrestamos ? explicar(x) : null;
              return (
                <li key={x.de + x.a}>
                  <div className="transferencia">
                    <span className="tr-persona">
                      <span className="avatar avatar-debe">{persona(x.de).nombre.slice(0, 1)}</span>
                      <span className="pequeno">{nombre(x.de)}</span>
                    </span>
                    <span className="tr-flecha">
                      <span className="tr-monto num">{colones(x.monto)}</span>
                      <span className="tr-linea" />
                      <span className="pequeno muted">le paga a</span>
                    </span>
                    <span className="tr-persona">
                      <span className="avatar">{persona(x.a).nombre.slice(0, 1)}</span>
                      <span className="pequeno">{nombre(x.a)}</span>
                    </span>
                  </div>
                  {exp && <p className="pequeno muted tr-explica">{exp} {x.de === yo ? 'Pagas' : `${nombre(x.de)} paga`} solo la diferencia: <strong>{colones(x.monto)}</strong>.</p>}
                </li>
              );
            })}
          </ul>
        )}
        {conPrestamos && finales.length > 0 && <p className="muted pequeno cuentas-nota">Cuando se paguen, marquen los préstamos como pagados en Préstamos.</p>}
      </section>

      {conReparto.map((c) => (
        <section key={c.id} className="tarjeta categorias">
          <h2>{c.nombre} · {colones(c.total)}</h2>
          <ul className="cuentas-lista">
            {c.filas.map((f) => (
              <li key={f.id} className="cuentas-fila">
                <span className="avatar">{persona(f.id).nombre.slice(0, 1)}</span>
                <span className="cuentas-txt">
                  <strong>{nombre(f.id)} · {f.pct}%</strong>
                  <span className="pequeno muted">Pagó {colones(f.puso)}</span>
                </span>
                <span className="num cuentas-saldo">{colones(f.toca)}</span>
              </li>
            ))}
          </ul>
          <p className="muted pequeno">A la derecha, lo que le toca a cada uno. Lo demás se reparte en partes iguales.</p>
        </section>
      ))}
    </Pantalla>
  );
}
