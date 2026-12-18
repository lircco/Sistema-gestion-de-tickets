import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function filterTickets(tickets, query) {
  const q = query.trim().toLowerCase();
  if (!q) return tickets;
  return tickets.filter(
    (t) =>
      String(t.id).includes(q) ||
      t.titulo?.toLowerCase().includes(q) ||
      t.descripcion?.toLowerCase().includes(q),
  );
}

// Horas transcurridas entre creado_el y actualizado_el de tickets CERRADO,
// como aproximación de lead time real (el backend no tiene un timestamp
// dedicado de resolución).
export function computeAvgLeadTimeHours(tickets) {
  const cerrados = tickets.filter((t) => t.estado === "CERRADO" && t.creado_el && t.actualizado_el);
  if (cerrados.length === 0) return null;
  const totalHours = cerrados.reduce((sum, t) => {
    const hours = (new Date(t.actualizado_el) - new Date(t.creado_el)) / 3600000;
    return sum + Math.max(hours, 0);
  }, 0);
  return totalHours / cerrados.length;
}

// Lead time promedio (horas) agrupado por area_nombre, solo tickets CERRADO.
export function computeLeadTimeByArea(tickets) {
  const cerrados = tickets.filter(
    (t) => t.estado === "CERRADO" && t.area_nombre && t.creado_el && t.actualizado_el,
  );
  const byArea = new Map();
  for (const t of cerrados) {
    const hours = Math.max((new Date(t.actualizado_el) - new Date(t.creado_el)) / 3600000, 0);
    const entry = byArea.get(t.area_nombre) || { sum: 0, count: 0 };
    entry.sum += hours;
    entry.count += 1;
    byArea.set(t.area_nombre, entry);
  }
  return [...byArea.entries()]
    .map(([area, { sum, count }]) => ({ area, count, hours: sum / count }))
    .sort((a, b) => a.area.localeCompare(b.area));
}

// Distribución porcentual real de tickets por categoria_nombre.
export function computeCategoriaDistribution(tickets) {
  const total = tickets.length;
  if (total === 0) return [];
  const byCategoria = new Map();
  for (const t of tickets) {
    const cat = t.categoria_nombre || "Sin categoría";
    byCategoria.set(cat, (byCategoria.get(cat) || 0) + 1);
  }
  return [...byCategoria.entries()]
    .map(([categoria, count]) => ({ categoria, percent: Math.round((count / total) * 100) }))
    .sort((a, b) => b.percent - a.percent);
}

// Heurística real de "SLA en riesgo": tickets de prioridad ALTA que
// todavía no se cerraron (no hay un campo de deadline/SLA en el backend).
export function computeSlaEnRiesgo(tickets) {
  return tickets.filter((t) => t.prioridad === "ALTA" && t.estado !== "CERRADO").length;
}

// Porcentaje real de tickets resueltos (CERRADO) sobre el total.
export function computeResolvedRate(tickets) {
  const total = tickets.length;
  const cerrados = tickets.filter((t) => t.estado === "CERRADO").length;
  return { cerrados, total, percent: total === 0 ? 0 : Math.round((cerrados / total) * 100) };
}

// Desglose por área administrativa para tablas e informes impresos.
export function computeAreaBreakdown(tickets) {
  const byArea = new Map();
  for (const t of tickets) {
    const area = t.area_nombre || "Sin área asignada";
    const entry = byArea.get(area) || {
      area,
      total: 0,
      abiertos: 0,
      enProgreso: 0,
      cerrados: 0,
      leadSum: 0,
      leadCount: 0,
    };
    entry.total += 1;
    if (t.estado === "ABIERTO") entry.abiertos += 1;
    else if (t.estado === "EN_PROGRESO") entry.enProgreso += 1;
    else if (t.estado === "CERRADO") {
      entry.cerrados += 1;
      if (t.creado_el && t.actualizado_el) {
        const hours = Math.max((new Date(t.actualizado_el) - new Date(t.creado_el)) / 3600000, 0);
        entry.leadSum += hours;
        entry.leadCount += 1;
      }
    }
    byArea.set(area, entry);
  }
  return [...byArea.values()]
    .map(({ area, total, abiertos, enProgreso, cerrados, leadSum, leadCount }) => ({
      area,
      total,
      abiertos,
      enProgreso,
      cerrados,
      avgLeadTimeHours: leadCount > 0 ? leadSum / leadCount : null,
    }))
    .sort((a, b) => b.total - a.total || a.area.localeCompare(b.area));
}

// Distribución de tickets por categoría con cantidad y porcentaje.
export function computeCategoriaBreakdown(tickets) {
  const total = tickets.length;
  if (total === 0) return [];
  const byCategoria = new Map();
  for (const t of tickets) {
    const cat = t.categoria_nombre || "Sin categoría";
    byCategoria.set(cat, (byCategoria.get(cat) || 0) + 1);
  }
  return [...byCategoria.entries()]
    .map(([categoria, count]) => ({
      categoria,
      count,
      percent: Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.count - a.count || a.categoria.localeCompare(b.categoria));
}

// Conteo de tickets por estado y por prioridad.
export function computeStatusAndPriorityBreakdown(tickets) {
  const status = { ABIERTO: 0, EN_PROGRESO: 0, CERRADO: 0 };
  const priority = { ALTA: 0, MEDIA: 0, BAJA: 0 };
  for (const t of tickets) {
    if (t.estado in status) status[t.estado] += 1;
    if (t.prioridad in priority) priority[t.prioridad] += 1;
  }
  return { status, priority };
}

// Etiqueta del autor de un mensaje del chat. Para el personal agrega el área
// desde la que respondió ("Ana Martínez - Staff de Soporte"), que es la que
// guarda el backend al momento de responder, no el área actual del ticket:
// así se nota en el historial cuando un ticket fue derivado.
export function etiquetaAutorMensaje(respuesta) {
  const nombre = respuesta.autor_nombre;
  let rol = null;
  if (respuesta.autor_rol === "STAFF") {
    rol = respuesta.autor_area ? `Staff de ${respuesta.autor_area}` : "Staff";
  } else if (respuesta.autor_rol === "SUPERVISOR") {
    rol = respuesta.autor_area ? `Supervisor de ${respuesta.autor_area}` : "Supervisor";
  }
  if (!rol) return nombre || "";
  return nombre ? `${nombre} - ${rol}` : rol;
}
