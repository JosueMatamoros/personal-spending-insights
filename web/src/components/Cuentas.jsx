import { ArrowRight, Scale } from 'lucide-react';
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

export default function Cuentas({ grupo, movimientos, yo, mesNombre }) {
  if (!movimientos.length) return null;
  const { personas, pagos } = calcularCuentas(grupo, movimientos);
  const nombre = (p) => (p.id === yo ? 'Tú' : p.nombre);
  return (
    <section className="tarjeta categorias cuentas">
      <h2 className="tit-icono"><Scale size={18} strokeWidth={2} color="var(--musgo)" /> Cuentas de {mesNombre}</h2>
      <ul className="cuentas-lista">
        {personas.map((p) => (
          <li key={p.id} className="cuentas-fila">
            <span className="avatar">{p.nombre.slice(0, 1)}</span>
            <span className="cuentas-txt">
              <strong>{nombre(p)}</strong>
              <span className="pequeno muted">Puso {colones(p.puso)} · le toca {colones(p.toca)}</span>
            </span>
            <span className={'num cuentas-saldo ' + (p.saldo > 0.5 ? 'baja' : p.saldo < -0.5 ? 'sube' : '')}>
              {Math.abs(p.saldo) < 1 ? 'Parejo' : (p.saldo > 0 ? '+' : '−') + colones(Math.abs(p.saldo))}
            </span>
          </li>
        ))}
      </ul>
      {pagos.length > 0 ? (
        <ul className="cuentas-pagos">
          {pagos.map((x) => (
            <li key={x.de.id + x.a.id}>
              <strong>{nombre(x.de)}</strong> <ArrowRight size={15} strokeWidth={2.2} /> <strong>{nombre(x.a)}</strong>
              <span className="num">{colones(x.monto)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted pequeno">Están parejos: nadie le debe a nadie.</p>
      )}
      <p className="muted pequeno cuentas-nota">Servicios se reparten según el porcentaje de cada uno; lo demás, en partes iguales.</p>
    </section>
  );
}
