import { describe, it, expect } from "vitest";
import {
  cn,
  filterTickets,
  computeAvgLeadTimeHours,
  computeLeadTimeByArea,
  computeCategoriaDistribution,
  computeSlaEnRiesgo,
  computeResolvedRate,
  computeAreaBreakdown,
  computeCategoriaBreakdown,
  computeStatusAndPriorityBreakdown,
  etiquetaAutorMensaje,
} from "./utils";

describe("cn utility", () => {
  it("combines class names correctly", () => {
    expect(cn("btn", "btn-primary")).toBe("btn btn-primary");
  });

  it("handles conditional classes", () => {
    expect(cn("btn", true && "active", false && "hidden")).toBe("btn active");
  });

  it("merges tailwind classes correctly", () => {
    // twMerge logic: px-2 and px-4 should result in px-4
    expect(cn("px-2", "px-4")).toBe("px-4");
  });
});

describe("filterTickets", () => {
  const tickets = [
    { id: 1, titulo: "No enciende la PC", descripcion: "El equipo no prende" },
    { id: 2, titulo: "Falla de red", descripcion: "Sin acceso a wifi" },
    { id: 12, titulo: "Otro ticket", descripcion: "Sin relacion" },
  ];

  it("returns all tickets when the query is empty", () => {
    expect(filterTickets(tickets, "")).toEqual(tickets);
    expect(filterTickets(tickets, "   ")).toEqual(tickets);
  });

  it("matches by id substring", () => {
    expect(filterTickets(tickets, "12")).toEqual([tickets[2]]);
  });

  it("matches by titulo case-insensitively", () => {
    expect(filterTickets(tickets, "RED")).toEqual([tickets[1]]);
  });

  it("matches by descripcion", () => {
    expect(filterTickets(tickets, "wifi")).toEqual([tickets[1]]);
  });

  it("returns an empty array when nothing matches", () => {
    expect(filterTickets(tickets, "inexistente")).toEqual([]);
  });
});

describe("computeAvgLeadTimeHours", () => {
  it("returns null when there are no closed tickets", () => {
    const tickets = [
      {
        estado: "ABIERTO",
        creado_el: "2026-01-01T00:00:00Z",
        actualizado_el: "2026-01-02T00:00:00Z",
      },
    ];
    expect(computeAvgLeadTimeHours(tickets)).toBeNull();
  });

  it("averages the hours between creado_el and actualizado_el for closed tickets only", () => {
    const tickets = [
      {
        estado: "CERRADO",
        creado_el: "2026-01-01T00:00:00Z",
        actualizado_el: "2026-01-01T10:00:00Z",
      }, // 10h
      {
        estado: "CERRADO",
        creado_el: "2026-01-01T00:00:00Z",
        actualizado_el: "2026-01-01T20:00:00Z",
      }, // 20h
      {
        estado: "ABIERTO",
        creado_el: "2026-01-01T00:00:00Z",
        actualizado_el: "2026-01-05T00:00:00Z",
      }, // ignorado
    ];
    expect(computeAvgLeadTimeHours(tickets)).toBe(15);
  });

  it("prioritizes explicit cerrado_el over actualizado_el when present", () => {
    const tickets = [
      {
        estado: "CERRADO",
        creado_el: "2026-01-01T00:00:00Z",
        cerrado_el: "2026-01-01T06:00:00Z", // 6h real
        actualizado_el: "2026-01-05T00:00:00Z", // edición posterior ignorada
      },
      {
        estado: "CERRADO",
        creado_el: "2026-01-01T00:00:00Z",
        cerrado_el: null, // fallback legado -> 10h
        actualizado_el: "2026-01-01T10:00:00Z",
      },
    ];
    expect(computeAvgLeadTimeHours(tickets)).toBe(8);
  });
});

describe("computeLeadTimeByArea", () => {
  it("groups average lead time hours by area_nombre, closed tickets only", () => {
    const tickets = [
      {
        estado: "CERRADO",
        area_nombre: "Soporte Técnico",
        creado_el: "2026-01-01T00:00:00Z",
        actualizado_el: "2026-01-01T06:00:00Z",
      },
      {
        estado: "CERRADO",
        area_nombre: "Soporte Técnico",
        creado_el: "2026-01-01T00:00:00Z",
        actualizado_el: "2026-01-01T18:00:00Z",
      },
      {
        estado: "CERRADO",
        area_nombre: "Mesa de Entradas",
        creado_el: "2026-01-01T00:00:00Z",
        actualizado_el: "2026-01-01T04:00:00Z",
      },
      {
        estado: "ABIERTO",
        area_nombre: "Mesa de Entradas",
        creado_el: "2026-01-01T00:00:00Z",
        actualizado_el: "2026-01-02T00:00:00Z",
      },
    ];
    expect(computeLeadTimeByArea(tickets)).toEqual([
      { area: "Mesa de Entradas", count: 1, hours: 4 },
      { area: "Soporte Técnico", count: 2, hours: 12 },
    ]);
  });
});

describe("computeCategoriaDistribution", () => {
  it("returns the percentage of tickets per categoria_nombre, sorted descending", () => {
    const tickets = [
      { categoria_nombre: "Hardware" },
      { categoria_nombre: "Hardware" },
      { categoria_nombre: "Hardware" },
      { categoria_nombre: "Redes" },
    ];
    expect(computeCategoriaDistribution(tickets)).toEqual([
      { categoria: "Hardware", percent: 75 },
      { categoria: "Redes", percent: 25 },
    ]);
  });

  it("returns an empty array when there are no tickets", () => {
    expect(computeCategoriaDistribution([])).toEqual([]);
  });
});

describe("computeSlaEnRiesgo", () => {
  it("falls back to ALTA priority open tickets when sla_vencimiento is absent", () => {
    const tickets = [
      { prioridad: "ALTA", estado: "ABIERTO" },
      { prioridad: "ALTA", estado: "EN_PROGRESO" },
      { prioridad: "ALTA", estado: "CERRADO" },
      { prioridad: "MEDIA", estado: "ABIERTO" },
    ];
    expect(computeSlaEnRiesgo(tickets)).toBe(2);
  });

  it("uses explicit sla_vencimiento (overdue or within 4h) and ignores closed tickets", () => {
    const now = new Date("2026-05-10T12:00:00Z");
    const tickets = [
      // Vencido (hace 2h) -> en riesgo aunque sea MEDIA
      { prioridad: "MEDIA", estado: "ABIERTO", sla_vencimiento: "2026-05-10T10:00:00Z" },
      // Próximo a vencer (en 3h, <= 4h) -> en riesgo
      { prioridad: "BAJA", estado: "EN_PROGRESO", sla_vencimiento: "2026-05-10T15:00:00Z" },
      // A tiempo (en 20h) -> NO en riesgo aunque sea ALTA
      { prioridad: "ALTA", estado: "ABIERTO", sla_vencimiento: "2026-05-11T08:00:00Z" },
      // Cerrado con SLA vencido -> NO en riesgo
      { prioridad: "ALTA", estado: "CERRADO", sla_vencimiento: "2026-05-09T00:00:00Z" },
      // Dato legado sin sla_vencimiento y prioridad ALTA -> fallback en riesgo
      { prioridad: "ALTA", estado: "ABIERTO", sla_vencimiento: null },
    ];
    expect(computeSlaEnRiesgo(tickets, now)).toBe(3);
  });
});

describe("computeResolvedRate", () => {
  it("computes the closed/total percentage", () => {
    const tickets = [
      { estado: "CERRADO" },
      { estado: "CERRADO" },
      { estado: "ABIERTO" },
      { estado: "EN_PROGRESO" },
    ];
    expect(computeResolvedRate(tickets)).toEqual({ cerrados: 2, total: 4, percent: 50 });
  });

  it("handles an empty ticket list without dividing by zero", () => {
    expect(computeResolvedRate([])).toEqual({ cerrados: 0, total: 0, percent: 0 });
  });
});

describe("computeAreaBreakdown", () => {
  it("computes counts by status and average lead time per area", () => {
    const tickets = [
      {
        area_nombre: "Soporte Técnico",
        estado: "CERRADO",
        creado_el: "2026-01-01T00:00:00Z",
        actualizado_el: "2026-01-01T08:00:00Z",
      },
      { area_nombre: "Soporte Técnico", estado: "ABIERTO" },
      { area_nombre: "Alumnado", estado: "EN_PROGRESO" },
    ];
    expect(computeAreaBreakdown(tickets)).toEqual([
      {
        area: "Soporte Técnico",
        total: 2,
        abiertos: 1,
        enProgreso: 0,
        cerrados: 1,
        avgLeadTimeHours: 8,
      },
      {
        area: "Alumnado",
        total: 1,
        abiertos: 0,
        enProgreso: 1,
        cerrados: 0,
        avgLeadTimeHours: null,
      },
    ]);
  });
});

describe("computeCategoriaBreakdown", () => {
  it("returns count and percentage per category sorted descending", () => {
    const tickets = [
      { categoria_nombre: "Sistemas" },
      { categoria_nombre: "Sistemas" },
      { categoria_nombre: "Sistemas" },
      { categoria_nombre: "Becas" },
    ];
    expect(computeCategoriaBreakdown(tickets)).toEqual([
      { categoria: "Sistemas", count: 3, percent: 75 },
      { categoria: "Becas", count: 1, percent: 25 },
    ]);
  });
});

describe("computeStatusAndPriorityBreakdown", () => {
  it("counts tickets grouped by status and priority", () => {
    const tickets = [
      { estado: "ABIERTO", prioridad: "ALTA" },
      { estado: "EN_PROGRESO", prioridad: "ALTA" },
      { estado: "CERRADO", prioridad: "BAJA" },
    ];
    expect(computeStatusAndPriorityBreakdown(tickets)).toEqual({
      status: { ABIERTO: 1, EN_PROGRESO: 1, CERRADO: 1 },
      priority: { ALTA: 2, MEDIA: 0, BAJA: 1 },
    });
  });
});

describe("etiquetaAutorMensaje", () => {
  it("muestra nombre completo y área desde la que respondió el staff", () => {
    expect(
      etiquetaAutorMensaje({
        autor_nombre: "Ana Martínez",
        autor_rol: "STAFF",
        autor_area: "Soporte",
      }),
    ).toBe("Ana Martínez - Staff de Soporte");
  });

  it("indica el área del supervisor o solo el rol si no tiene área", () => {
    expect(
      etiquetaAutorMensaje({
        autor_nombre: "Laura Gómez",
        autor_rol: "SUPERVISOR",
        autor_area: "Alumnado",
      }),
    ).toBe("Laura Gómez - Supervisor de Alumnado");
    expect(
      etiquetaAutorMensaje({
        autor_nombre: "Laura Gómez",
        autor_rol: "SUPERVISOR",
        autor_area: null,
      }),
    ).toBe("Laura Gómez - Supervisor");
    expect(etiquetaAutorMensaje({ autor_rol: "STAFF" })).toBe("Staff");
  });

  it("deja solo el nombre para los mensajes del estudiante", () => {
    expect(
      etiquetaAutorMensaje({
        autor_nombre: "Juan Pérez",
        autor_rol: "ESTUDIANTE",
        autor_area: null,
      }),
    ).toBe("Juan Pérez");
  });
});
