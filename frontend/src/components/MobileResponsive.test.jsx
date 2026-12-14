import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AppShell from "./AppShell";
import UserTicketsTable from "./user/UserTicketsTable";
import TicketsTable from "./admin/TicketsTable";
import AreaManagementSection from "./admin/AreaManagementSection";

vi.mock("@mui/icons-material", () => {
  const stub = (name) => () => <span data-icon={name} />;
  return {
    MenuOutlined: stub("MenuOutlined"),
    SearchOutlined: stub("SearchOutlined"),
    DarkModeOutlined: stub("DarkModeOutlined"),
    LightModeOutlined: stub("LightModeOutlined"),
    NotificationsNoneOutlined: stub("NotificationsNoneOutlined"),
    SupportAgentOutlined: stub("SupportAgentOutlined"),
    LogoutOutlined: stub("LogoutOutlined"),
    SchoolOutlined: stub("SchoolOutlined"),
    DeleteSweepOutlined: stub("DeleteSweepOutlined"),
    CloseOutlined: stub("CloseOutlined"),
    AddCircleOutlined: stub("AddCircleOutlined"),
    AttachFileOutlined: stub("AttachFileOutlined"),
    KeyboardArrowDownOutlined: stub("KeyboardArrowDownOutlined"),
  };
});

vi.mock("../lib/api", () => ({
  api: {
    getNotificaciones: vi.fn().mockResolvedValue([]),
    marcarNotificacionLeida: vi.fn().mockResolvedValue({}),
    marcarTodasNotificacionesLeidas: vi.fn().mockResolvedValue({}),
    abrirAdjunto: vi.fn().mockResolvedValue(undefined),
  },
}));

function mockViewportWidth(width) {
  window.matchMedia = vi.fn().mockImplementation((query) => {
    const maxMatch = query.match(/max-width:\s*([\d.]+)px/);
    const minMatch = query.match(/min-width:\s*([\d.]+)px/);
    let matches = false;
    if (maxMatch) matches = width <= parseFloat(maxMatch[1]);
    else if (minMatch) matches = width >= parseFloat(minMatch[1]);

    return {
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    };
  });
}

const SAMPLE_TICKET = {
  id: 101,
  titulo: "No funciona el campus",
  descripcion: "Al iniciar sesión devuelve error 500",
  categoria_nombre: "Sistemas",
  area_nombre: "Soporte Técnico",
  estado: "ABIERTO",
  prioridad: "ALTA",
  creado_el: "2026-08-10T12:00:00Z",
  creado_por_nombre: "Juan Pérez",
};

describe("Adaptación mobile (Issue #205)", () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  describe("AppShell header en mobile vs escritorio", () => {
    const items = [{ key: "dashboard", label: "Inicio", icon: null }];

    it("en mobile (375px) muestra menú hamburguesa, marca UNRaf y lupa desplegable", () => {
      mockViewportWidth(375);
      const onSearchChange = vi.fn();

      render(
        <MemoryRouter>
          <AppShell
            items={items}
            active="dashboard"
            onSelect={vi.fn()}
            onLogout={vi.fn()}
            user={{ name: "Alumno Test", role: "Alumno UNRaf" }}
            mode="light"
            onToggleMode={vi.fn()}
            searchValue=""
            onSearchChange={onSearchChange}
          >
            <div>Contenido</div>
          </AppShell>
        </MemoryRouter>,
      );

      expect(screen.getByLabelText("Abrir menú")).toBeInTheDocument();
      expect(screen.getByText("UNRaf")).toBeInTheDocument();

      const searchBtn = screen.getByLabelText("Buscar tickets");
      fireEvent.click(searchBtn);

      const input = screen.getByLabelText("Buscar ticket por ID o asunto");
      expect(input).toBeInTheDocument();

      fireEvent.change(input, { target: { value: "campus" } });
      expect(onSearchChange).toHaveBeenCalledWith("campus");

      fireEvent.click(screen.getByLabelText("Cerrar búsqueda"));
      expect(onSearchChange).toHaveBeenCalledWith("");
      expect(screen.queryByLabelText("Buscar ticket por ID o asunto")).not.toBeInTheDocument();
    });

    it("en escritorio (1280px) no muestra el botón de menú hamburguesa ni lupa desplegable", () => {
      mockViewportWidth(1280);

      render(
        <MemoryRouter>
          <AppShell
            items={items}
            active="dashboard"
            onSelect={vi.fn()}
            onLogout={vi.fn()}
            user={{ name: "Alumno Test", role: "Alumno UNRaf" }}
            mode="light"
            onToggleMode={vi.fn()}
            searchValue=""
            onSearchChange={vi.fn()}
          >
            <div>Contenido</div>
          </AppShell>
        </MemoryRouter>,
      );

      expect(screen.queryByLabelText("Abrir menú")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Buscar tickets")).not.toBeInTheDocument();
    });
  });

  describe("Tablas de tickets: tarjetas en mobile y tabla en escritorio", () => {
    it("UserTicketsTable renderiza tarjetas en 375px y tabla en 1280px", () => {
      const onOpenTicket = vi.fn();

      mockViewportWidth(375);
      const { unmount } = render(
        <UserTicketsTable
          tickets={[SAMPLE_TICKET]}
          onOpenNew={vi.fn()}
          onOpenTicket={onOpenTicket}
        />,
      );
      const card = screen.getByTestId("ticket-mobile-card-101");
      expect(card).toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      fireEvent.click(card);
      expect(onOpenTicket).toHaveBeenCalledWith(SAMPLE_TICKET);
      unmount();

      mockViewportWidth(1280);
      render(
        <UserTicketsTable
          tickets={[SAMPLE_TICKET]}
          onOpenNew={vi.fn()}
          onOpenTicket={onOpenTicket}
        />,
      );
      expect(screen.getByRole("table")).toBeInTheDocument();
      expect(screen.queryByTestId("ticket-mobile-card-101")).not.toBeInTheDocument();
    });

    it("TicketsTable (staff) renderiza tarjetas en 375px y tabla en 1280px", () => {
      const onOpenTicket = vi.fn();

      mockViewportWidth(375);
      const { unmount } = render(
        <TicketsTable
          tickets={[SAMPLE_TICKET]}
          onOpenTicket={onOpenTicket}
          admin={{ rol: "SUPERVISOR" }}
        />,
      );
      const card = screen.getByTestId("ticket-mobile-card-101");
      expect(card).toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      fireEvent.click(card);
      expect(onOpenTicket).toHaveBeenCalledWith(SAMPLE_TICKET);
      unmount();

      mockViewportWidth(1280);
      render(
        <TicketsTable
          tickets={[SAMPLE_TICKET]}
          onOpenTicket={onOpenTicket}
          admin={{ rol: "SUPERVISOR" }}
        />,
      );
      expect(screen.getByRole("table")).toBeInTheDocument();
      expect(screen.queryByTestId("ticket-mobile-card-101")).not.toBeInTheDocument();
    });

    it("AreaManagementSection renderiza tarjetas en 375px y tabla en 1280px", () => {
      const onOpenTicket = vi.fn();

      mockViewportWidth(375);
      const { unmount } = render(
        <AreaManagementSection
          tickets={[SAMPLE_TICKET]}
          admin={{ rol: "STAFF", area_nombre: "Soporte Técnico" }}
          onOpenTicket={onOpenTicket}
        />,
      );
      expect(screen.getByTestId("ticket-mobile-card-101")).toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      unmount();

      mockViewportWidth(1280);
      render(
        <AreaManagementSection
          tickets={[SAMPLE_TICKET]}
          admin={{ rol: "STAFF", area_nombre: "Soporte Técnico" }}
          onOpenTicket={onOpenTicket}
        />,
      );
      expect(screen.getByRole("table")).toBeInTheDocument();
      expect(screen.queryByTestId("ticket-mobile-card-101")).not.toBeInTheDocument();
    });
  });
});
