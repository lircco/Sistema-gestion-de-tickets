import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import TicketDetail from "./TicketDetail";
import { api } from "../../lib/api";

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
    getAreas: vi.fn().mockResolvedValue([{ id: 1, nombre: "Soporte Técnico" }]),
    updateTicket: vi.fn(),
    deleteTicket: vi.fn(),
    enviarRespuesta: vi.fn(),
    abrirAdjunto: vi.fn(),
  },
}));

const SAMPLE_TICKET = {
  id: 105,
  titulo: "No funciona el proyector del Aula 4",
  descripcion: "Al encender el proyector no detecta señal HDMI.",
  estado: "ABIERTO",
  prioridad: "ALTA",
  area_responsable: 1,
  area_nombre: "Soporte Técnico",
  categoria_nombre: "Infraestructura",
  creado_por_nombre: "jperez",
  creado_por_first_name: "Juan",
  creado_por_last_name: "Pérez",
  creado_por_email: "jperez@unraf.edu.ar",
  creado_por_rol: "ESTUDIANTE",
  creado_el: "2026-12-10T10:00:00Z",
  respuestas: [],
};

function renderTicketDetail({
  admin,
  onBack = vi.fn(),
  onTicketUpdated = vi.fn().mockResolvedValue(undefined),
}) {
  return render(
    <MemoryRouter initialEntries={["/admin/tickets/105"]}>
      <Routes>
        <Route
          path="/admin/tickets/:id"
          element={
            <TicketDetail
              tickets={[SAMPLE_TICKET]}
              admin={admin}
              onBack={onBack}
              onTicketUpdated={onTicketUpdated}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("TicketDetail — Eliminar Ticket por Supervisor (Issue #211)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getAreas.mockResolvedValue([{ id: 1, nombre: "Soporte Técnico" }]);
  });

  it("muestra el botón Eliminar Ticket en Acciones Rápidas solo para SUPERVISOR", () => {
    renderTicketDetail({ admin: { username: "sup", rol: "SUPERVISOR" } });

    expect(screen.getByText("Acciones Rápidas")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Eliminar Ticket/i })).toBeInTheDocument();
  });

  it("oculta el botón Eliminar Ticket para usuarios con rol STAFF", () => {
    renderTicketDetail({ admin: { username: "staff1", rol: "STAFF" } });

    expect(screen.getByText("Acciones Rápidas")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cerrar Ticket/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Eliminar Ticket/i })).not.toBeInTheDocument();
  });

  it("abre diálogo de confirmación y permite cancelar sin borrar el ticket", async () => {
    renderTicketDetail({ admin: { username: "sup", rol: "SUPERVISOR" } });

    fireEvent.click(screen.getByRole("button", { name: /Eliminar Ticket/i }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/Eliminar ticket #105/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/No funciona el proyector del Aula 4/i)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: /Cancelar/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(api.deleteTicket).not.toHaveBeenCalled();
  });

  it("elimina el ticket al confirmar, actualiza datos y vuelve al listado", async () => {
    api.deleteTicket.mockResolvedValueOnce(true);
    const onBack = vi.fn();
    const onTicketUpdated = vi.fn().mockResolvedValue(undefined);

    renderTicketDetail({
      admin: { username: "sup", rol: "SUPERVISOR" },
      onBack,
      onTicketUpdated,
    });

    fireEvent.click(screen.getByRole("button", { name: /Eliminar Ticket/i }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /^Eliminar$/i }));

    await waitFor(() => {
      expect(api.deleteTicket).toHaveBeenCalledWith(105);
      expect(onTicketUpdated).toHaveBeenCalledTimes(1);
      expect(onBack).toHaveBeenCalledTimes(1);
    });
  });

  it("muestra un mensaje de error y no navega si falla la eliminación", async () => {
    api.deleteTicket.mockRejectedValueOnce(new Error("Solo un supervisor puede eliminar tickets."));
    const onBack = vi.fn();
    const onTicketUpdated = vi.fn();

    renderTicketDetail({
      admin: { username: "sup", rol: "SUPERVISOR" },
      onBack,
      onTicketUpdated,
    });

    fireEvent.click(screen.getByRole("button", { name: /Eliminar Ticket/i }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /^Eliminar$/i }));

    await waitFor(() => {
      expect(screen.getByText("Solo un supervisor puede eliminar tickets.")).toBeInTheDocument();
    });
    expect(onBack).not.toHaveBeenCalled();
    expect(onTicketUpdated).not.toHaveBeenCalled();
  });
});
