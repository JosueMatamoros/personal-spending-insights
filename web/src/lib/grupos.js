// Lo que me toca de los grupos con cuentas (ej. KG Depa) aparece en mis gastos
// personales: solo mi parte (33% de la comida, 25% de los servicios…), en la
// categoría personal equivalente y marcado con el grupo.

/** Fracción que le toca a `yo` de un gasto del grupo según el reparto de su categoría. */
export function fraccionDe(grupo, categoriaId, yo) {
  const ids = grupo.miembros.map((m) => m.id);
  const r = (grupo.categorias || []).find((c) => c.id === categoriaId)?.reparto;
  const total = r ? ids.reduce((s, id) => s + (Number(r[id]) || 0), 0) : 0;
  return total > 0 ? (Number(r[yo]) || 0) / total : 1 / ids.length;
}

export function partesDeGrupos(datos, yo) {
  const persCats = datos.personal?.categorias || [];
  const porClave = Object.fromEntries(persCats.filter((c) => c.clave).map((c) => [c.clave.toLowerCase(), c]));
  const porNombre = Object.fromEntries(persCats.map((c) => [c.nombre.toLowerCase(), c]));
  const otros = porClave.otros || porNombre.otros || null;
  const out = [];
  for (const g of datos.grupos || []) {
    if (!g.liquidacion || !g.miembros.some((m) => m.id === yo)) continue;
    for (const m of g.movimientos || []) {
      if (m.caja) continue;
      const frac = fraccionDe(g, m.categoriaId, yo);
      if (frac <= 0) continue;
      const cg = (g.categorias || []).find((c) => c.id === m.categoriaId);
      const pc = (cg && (porClave[(cg.clave || '').toLowerCase()] || porNombre[cg.nombre.toLowerCase()])) || otros;
      out.push({
        ...m,
        id: `grupo:${m.id}`,
        origenId: m.id,
        monto: Math.round(m.monto * frac * 100) / 100,
        montoTotal: m.monto,
        pct: Math.round(frac * 100),
        cobros: [],
        zona: null,
        categoriaId: pc?.id || null,
        categoria: pc?.nombre || '',
        deGrupo: { id: g.id, nombre: g.nombre, color: g.color },
      });
    }
  }
  return out;
}

/** Préstamos de los grupos donde estoy: lo que me deben y lo que debo. */
export function prestamosMios(datos, yo) {
  const meDeben = [];
  const debo = [];
  for (const g of datos.grupos || []) {
    const nombre = (id) => g.miembros.find((m) => m.id === id)?.nombre || 'Alguien';
    for (const d of g.deudas || []) {
      if (d.pagadoEn) continue;
      const item = { id: d.id, deuda: true, monto: d.monto, comercio: d.motivo || 'Préstamo', fecha: d.creado, grupo: g.nombre, grupoColor: g.color };
      if (d.acreedor === yo) meDeben.push({ ...item, persona: nombre(d.deudor) });
      if (d.deudor === yo) debo.push({ ...item, persona: nombre(d.acreedor) });
    }
  }
  return { meDeben, debo };
}

/** Cambia (o borra con null) una deuda en los datos locales. */
export const conDeuda = (d, id, cambios) => ({
  ...d,
  grupos: d.grupos.map((g) => (g.deudas ? { ...g, deudas: cambios === null ? g.deudas.filter((x) => x.id !== id) : g.deudas.map((x) => (x.id === id ? { ...x, ...cambios } : x)) } : g)),
});
export const agregarDeudaLocal = (d, grupoId, deuda) => ({
  ...d, grupos: d.grupos.map((g) => (g.id === grupoId ? { ...g, deudas: [deuda, ...(g.deudas || [])] } : g)),
});
export const conProgramado = (d, grupoId, id, cambios) => ({
  ...d, grupos: d.grupos.map((g) => (g.id === grupoId ? { ...g, programados: (g.programados || []).map((p) => (p.id === id ? { ...p, ...cambios } : p)) } : g)),
});
/** Marca cobros personales como pagados (o no) en los datos locales. */
export const conCobros = (d, ids, pagado) => ({
  ...d,
  personal: { ...d.personal, movimientos: d.personal.movimientos.map((m) => (m.cobros?.some((k) => ids.includes(k.id)) ? { ...m, cobros: m.cobros.map((k) => (ids.includes(k.id) ? { ...k, pagado } : k)) } : m)) },
});
