import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import TicketDetail from "../admin/TicketDetail";
import UserTicketDetail from "../user/UserTicketDetail";
import TicketPrintSheet from "./TicketPrintSheet";

vi.mock("@mui/icons-material", () => {
  const Icon = () => <span />;
  return {
    ArrowBack: Icon,
    CallSplitOutlined: Icon,
    SwapHorizOutlined: Icon,
    HighlightOffOutlined: Icon,
    DeleteOutlineOutlined: Icon,
    PrintOutlined: Icon,
    SendOutlined: Icon,
    PriorityHighOutlined: Icon,
    AttachFileOutlined: Icon,
    LockOutlined: Icon,
  };
});

vi.mock("../../lib/api", () => ({
  api: {
    getAreas: vi.fn().mockResolvedValue([{ id: 4, nombre: "Soporte Técnico" }]),
    updateTicket: vi.fn(),
    enviarRespuesta: vi.fn(),
    abrirAdjunto: vi.fn(),
  },
}));

const SAMPLE_TICKET = {
  id: 11,
  titulo: "Error 502 al subir entrega de práctico en Campus Virtual",
  descripcion: "Al intentar subir el TP3 el Campus Virtual devuelve Error 502.",
  estado: "EN_PROGRESO",
  prioridad: "ALTA",
  area_responsable: 4,
  area_nombre: "Soporte Técnico",
  categoria_nombre: "Campus Virtual",
  archivo_adjunto: "/media/tickets/adjuntos/captura_error_502_campus.png",
  creado_por_nombre: "alumno",
  creado_por_first_name: "Juan",
  creado_por_last_name: "Pérez",
  creado_por_dni: "41234567",
  creado_por_email: "alumno@unraf.edu.ar",
  creado_por_rol: "ESTUDIANTE",
  creado_el: "2026-12-17T15:00:00Z",
  actualizado_el: "2026-12-17T16:10:00Z",
  respuestas: [
    {
      id: 1,
      autor_nombre: "Pedro Martínez",
      autor_rol: "STAFF",
      autor_dni: "30111222",
      mensaje: "Detectamos un pico de carga en Moodle y estamos ampliando el timeout.",
      creado_el: "2026-12-17T15:30:00Z",
    },
    {
      id: 2,
      autor_nombre: "Juan Pérez",
      autor_rol: "ESTUDIANTE",
      autor_dni: "41234567",
      mensaje: "Gracias Pedro, quedo atento para volver a intentar la subida.",
      creado_el: "2026-12-17T15:45:00Z",
    },
  ],
};

describe("TicketPrintSheet — Impresión institucional de tickets para Alumno, Staff y Supervisor (Issue #213)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renderiza la hoja institucional y oculta los controles de pantalla en vista de Alumno", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    render(
      <MemoryRouter initialEntries={["/tickets/11"]}>
        <Routes>
          <Route
            path="/tickets/:id"
            element={
              <UserTicketDetail
                tickets={[SAMPLE_TICKET]}
                user={{ name: "Juan Pérez", rol: "ESTUDIANTE" }}
                onBack={vi.fn()}
                onTicketUpdated={vi.fn()}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    const printBtn = screen.getByTitle("Imprimir ticket");
    expect(printBtn.closest(".no-print")).not.toBeNull();
    expect(
      screen.getByRole("button", { name: /Enviar Mensaje/i }).closest(".no-print"),
    ).not.toBeNull();

    const sheet = screen.getByTestId("ticket-print-sheet");
    expect(sheet).toHaveClass("print-only");
    expect(sheet).toHaveClass("print-report-sheet");

    expect(within(sheet).getByText("Comprobante de Ticket #11")).toBeInTheDocument();
    expect(within(sheet).getByText(/Juan Pérez \(Estudiante\)/)).toBeInTheDocument();
    expect(within(sheet).getByText("1. Datos del Solicitante")).toBeInTheDocument();
    expect(within(sheet).getByText("2. Gestión y Trazabilidad")).toBeInTheDocument();
    expect(within(sheet).getByText("3. Personal de Staff Interviniente")).toBeInTheDocument();
    expect(within(sheet).getByText("4. Descripción Inicial de la Solicitud")).toBeInTheDocument();
    expect(within(sheet).getByText("5. Historial de Conversación (2)")).toBeInTheDocument();
    expect(within(sheet).getAllByText(/captura_error_502_campus\.png/).length).toBeGreaterThan(0);
    expect(within(sheet).getByText(/Detectamos un pico de carga en Moodle/)).toBeInTheDocument();
    expect(within(sheet).queryByText("Enviar Mensaje")).not.toBeInTheDocument();

    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });

  it("renderiza la hoja institucional y oculta Acciones Rápidas en vista de Staff", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    render(
      <MemoryRouter initialEntries={["/admin/tickets/11"]}>
        <Routes>
          <Route
            path="/admin/tickets/:id"
            element={
              <TicketDetail
                tickets={[SAMPLE_TICKET]}
                admin={{
                  first_name: "Pedro",
                  last_name: "Martínez",
                  username: "staff_it",
                  rol: "STAFF",
                }}
                onBack={vi.fn()}
                onTicketUpdated={vi.fn()}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    const printBtn = screen.getByTitle("Imprimir ticket");
    expect(printBtn.closest(".no-print")).not.toBeNull();
    expect(
      screen.getByRole("button", { name: /Derivar Ticket/i }).closest(".no-print"),
    ).not.toBeNull();
    expect(
      screen.getByRole("button", { name: /Cerrar Ticket/i }).closest(".no-print"),
    ).not.toBeNull();

    const sheet = screen.getByTestId("ticket-print-sheet");
    expect(within(sheet).getByText(/Pedro Martínez \(Staff de Área\)/)).toBeInTheDocument();
    expect(within(sheet).queryByText("Acciones Rápidas")).not.toBeInTheDocument();
    expect(within(sheet).queryByText("Derivar Ticket")).not.toBeInTheDocument();

    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });

  it("muestra datos de Supervisor, estado cerrado y mensaje vacío cuando no hay respuestas", () => {
    render(
      <TicketPrintSheet
        ticket={{
          ...SAMPLE_TICKET,
          estado: "CERRADO",
          archivo_adjunto: null,
          respuestas: [],
        }}
        viewer={{
          first_name: "Supervisor",
          last_name: "Demo",
          username: "supervisor",
          rol: "SUPERVISOR",
        }}
      />,
    );

    const sheet = screen.getByTestId("ticket-print-sheet");
    expect(within(sheet).getByText(/Supervisor Demo \(Supervisor\)/)).toBeInTheDocument();
    expect(within(sheet).getByText("Sin adjunto")).toBeInTheDocument();
    expect(within(sheet).getByText("3. Descripción Inicial de la Solicitud")).toBeInTheDocument();
    expect(within(sheet).getByText("4. Historial de Conversación (0)")).toBeInTheDocument();
    expect(
      within(sheet).getByText(/Todavía no se registran respuestas de seguimiento/),
    ).toBeInTheDocument();
    expect(
      within(sheet).getByText(/Ticket cerrado · La conversación quedó en modo solo lectura/),
    ).toBeInTheDocument();
  });
});
