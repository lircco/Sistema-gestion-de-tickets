import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { api } from "./api";

const mockFetch = vi.fn();
global.fetch = mockFetch;

describe("api.abrirAdjunto", () => {
  let ventana;

  beforeEach(() => {
    vi.useFakeTimers();
    mockFetch.mockReset();
    localStorage.setItem("access_token", "tok");
    ventana = { location: { href: "" }, close: vi.fn() };
    vi.spyOn(window, "open").mockReturnValue(ventana);
    URL.createObjectURL = vi.fn(() => "blob:adjunto");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("descarga el adjunto legado por ticketId y revoca el ObjectURL", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, blob: async () => new Blob(["x"]) });

    await api.abrirAdjunto(5);

    expect(mockFetch.mock.calls[0][0]).toContain("tickets/5/adjunto/");
    expect(mockFetch.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
    expect(ventana.location.href).toBe("blob:adjunto");

    vi.advanceTimersByTime(60_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:adjunto");
  });

  it("descarga un adjunto específico usando adjuntoId", async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, blob: async () => new Blob(["pdf"]) });

    await api.abrirAdjunto(5, 19);

    expect(mockFetch.mock.calls[0][0]).toContain("tickets/5/adjuntos/19/");
    expect(mockFetch.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
    expect(ventana.location.href).toBe("blob:adjunto");
  });

  it("cierra la pestaña y lanza un error si el backend rechaza el pedido", async () => {
    mockFetch.mockResolvedValueOnce({ ok: false });

    await expect(api.abrirAdjunto(5, 19)).rejects.toThrow("No se pudo abrir el adjunto");
    expect(ventana.close).toHaveBeenCalled();
  });
});
