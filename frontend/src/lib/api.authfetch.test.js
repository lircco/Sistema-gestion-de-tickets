import { describe, it, expect, vi, beforeEach } from "vitest";
import { api, setOnSessionExpired, setRedirectHandler } from "./api";

const mockFetch = vi.fn();
global.fetch = mockFetch;

const ok = (data = {}) => ({ ok: true, status: 200, json: async () => data });
const unauthorized = () => ({ ok: false, status: 401, json: async () => ({ detail: "Expired" }) });

describe("pedidos autenticados y refresh automático en api.js", () => {
  let onExpired;
  let onRedirect;

  beforeEach(() => {
    mockFetch.mockReset();
    localStorage.clear();
    document.cookie = "csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";
    onExpired = vi.fn();
    onRedirect = vi.fn();
    setOnSessionExpired(onExpired);
    setRedirectHandler(onRedirect);
  });

  it("envía X-CSRFToken en mutaciones cuando existe la cookie csrftoken y lo omite en GET", async () => {
    document.cookie = "csrftoken=csrf-secret-123; path=/";
    mockFetch.mockResolvedValueOnce(ok([])).mockResolvedValueOnce(ok({ id: 3 }));

    await api.getCategorias();
    await api.updateTicket(3, { estado: "CERRADO" });

    expect(mockFetch.mock.calls[0][1].headers).not.toHaveProperty("X-CSRFToken");
    expect(mockFetch.mock.calls[1][1].headers["X-CSRFToken"]).toBe("csrf-secret-123");
  });

  it("envía credentials include y no expone header Authorization desde localStorage", async () => {
    mockFetch.mockResolvedValueOnce(ok([]));
    await api.getCategorias();
    const [, init] = mockFetch.mock.calls[0];
    expect(init.credentials).toBe("include");
    expect(init.headers).not.toHaveProperty("Authorization");
  });

  it("los objetos se envían como JSON con credentials include", async () => {
    mockFetch.mockResolvedValueOnce(ok());
    await api.updateTicket(3, { estado: "CERRADO" });
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toContain("tickets/3/");
    expect(init.method).toBe("PATCH");
    expect(init.credentials).toBe("include");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ estado: "CERRADO" }));
  });

  it("renueva sesión ante 401 con una sola llamada concurrente a /api/token/refresh/ y reintenta todos los pedidos", async () => {
    let resolveRefresh;
    const refreshDeferred = new Promise((resolve) => {
      resolveRefresh = resolve;
    });

    let statsCalls = 0;
    let categoriasCalls = 0;
    let refreshCalls = 0;

    mockFetch.mockImplementation((url) => {
      if (url.includes("token/refresh/")) {
        refreshCalls += 1;
        return refreshDeferred;
      }
      if (url.includes("tickets/estadisticas/")) {
        statsCalls += 1;
        return Promise.resolve(statsCalls === 1 ? unauthorized() : ok({ total: 4 }));
      }
      if (url.includes("categorias/")) {
        categoriasCalls += 1;
        return Promise.resolve(categoriasCalls === 1 ? unauthorized() : ok([{ id: 1 }]));
      }
      return Promise.resolve(ok());
    });

    const p1 = api.getStats();
    const p2 = api.getCategorias();

    // Esperamos un tick para que ambos pedidos reciban 401 y encolen sobre el mismo refresh.
    await Promise.resolve();
    await Promise.resolve();

    resolveRefresh(ok({ access: "nuevo" }));

    const [stats, categorias] = await Promise.all([p1, p2]);
    expect(stats).toEqual({ total: 4 });
    expect(categorias).toEqual([{ id: 1 }]);
    expect(refreshCalls).toBe(1);
    expect(onExpired).not.toHaveBeenCalled();
    expect(onRedirect).not.toHaveBeenCalled();
  });

  it("si falla el refresh limpia la sesión y redirige a /login", async () => {
    localStorage.setItem("access_token", "legacy");
    localStorage.setItem("refresh_token", "legacy-ref");

    mockFetch.mockImplementation((url) => {
      if (url.includes("token/refresh/")) {
        return Promise.resolve(unauthorized());
      }
      return Promise.resolve(unauthorized());
    });

    await expect(api.getStats()).rejects.toThrow("No se pudieron cargar las estadísticas");
    expect(localStorage.getItem("access_token")).toBeNull();
    expect(localStorage.getItem("refresh_token")).toBeNull();
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(onRedirect).toHaveBeenCalledWith("/login");
  });

  it("logout limpia tokens legados aunque falle el servidor sin disparar refresh", async () => {
    localStorage.setItem("access_token", "tok");
    localStorage.setItem("refresh_token", "ref");
    mockFetch.mockRejectedValueOnce(new Error("sin red"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await api.logout();
    expect(localStorage.getItem("access_token")).toBeNull();
    expect(localStorage.getItem("refresh_token")).toBeNull();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
