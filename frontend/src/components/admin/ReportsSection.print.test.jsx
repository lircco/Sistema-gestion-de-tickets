import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import ReportsSection from "./ReportsSection";

const SAMPLE_TICKETS = [
  {
    id: 10,
    titulo: "Caída del Campus Virtual",
    area_nombre: "Soporte Técnico",
    categoria_nombre: "Plataforma",
    estado: "EN_PROGRESO",
    prioridad: "ALTA",
    creado_el: "2026-08-10T10:00:00Z",
    actualizado_el: "2026-08-10T12:00:00Z",
  },
  {
    id: 11,
    titulo: "Certificado alumno regular",
    area_nombre: "Alumnado",
    categoria_nombre: "Certificados",
    estado: "CERRADO",
    prioridad: "MEDIA",
    creado_el: "2026-08-09T08:00:00Z",
    actualizado_el: "2026-08-09T14:00:00Z",
  },
  {
    id: 12,
    titulo: "Consulta de becas",
    area_nombre: "Bienestar Universitario",
    categoria_nombre: "Becas",
    estado: "ABIERTO",
    prioridad: "BAJA",
    creado_el: "2026-08-11T09:00:00Z",
    actualizado_el: "2026-08-11T09:00:00Z",
  },
];

describe("ReportsSection — Exportación a PDF (Issue #208)", () => {
  it("oculta los botones interactivos en la hoja impresa y renderiza el informe ejecutivo", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    render(
      <ReportsSection
        tickets={SAMPLE_TICKETS}
        stats={{ total: 3 }}
        admin={{
          first_name: "Sofía",
          last_name: "Morales",
          username: "admin_demo",
          rol: "SUPERVISOR",
        }}
      />,
    );

    // Los botones de pantalla están dentro del bloque marcado `no-print`.
    const btn30 = screen.getByRole("button", { name: "Últimos 30 días" });
    const btnPdf = screen.getByRole("button", { name: "Exportar PDF" });
    expect(btn30.closest(".no-print")).not.toBeNull();
    expect(btnPdf.closest(".no-print")).not.toBeNull();

    // La hoja ejecutiva `print-only` NO contiene botones de pantalla y muestra las secciones clave.
    const printSheet = screen.getByTestId("reports-print-sheet");
    expect(printSheet).toHaveClass("print-only");
    expect(within(printSheet).queryByText("Últimos 30 días")).not.toBeInTheDocument();
    expect(within(printSheet).queryByText("Exportar PDF")).not.toBeInTheDocument();

    expect(within(printSheet).getByText("Reporte Ejecutivo de Gestión")).toBeInTheDocument();
    expect(within(printSheet).getByText(/Sofía Morales \(Supervisor\)/)).toBeInTheDocument();
    expect(within(printSheet).getByText("1. Indicadores Clave")).toBeInTheDocument();
    expect(
      within(printSheet).getByText("4. Rendimiento por Área Administrativa"),
    ).toBeInTheDocument();
    expect(within(printSheet).getByText("5. Consultas por Categoría")).toBeInTheDocument();
    expect(
      within(printSheet).getByText(/6\. Atención Prioritaria — Tickets de Prioridad Alta/),
    ).toBeInTheDocument();
    expect(within(printSheet).getByText("Caída del Campus Virtual")).toBeInTheDocument();

    fireEvent.click(btnPdf);
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });
});
