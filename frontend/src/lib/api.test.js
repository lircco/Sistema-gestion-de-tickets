import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { api, setOnSessionExpired, setRedirectHandler } from "./api";

const mockFetch = vi.fn();
global.fetch = mockFetch;

describe("api.js", () => {
  beforeEach(() => {
    mockFetch.mockClear();
    localStorage.clear();
    setOnSessionExpired(null);
    setRedirectHandler(vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("login authenticates with credentials include without saving tokens in localStorage and fetches profile", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ access: "fake-access", refresh: "fake-refresh" }),
    });
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 1, username: "testuser" }),
    });

    const result = await api.login("testuser", "password123");

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("token/"),
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      }),
    );
    expect(mockFetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining("me/"),
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      }),
    );
    expect(localStorage.getItem("access_token")).toBeNull();
    expect(localStorage.getItem("refresh_token")).toBeNull();
    expect(result).toEqual({ id: 1, username: "testuser" });
  });

  it("login should throw error on invalid credentials", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 401,
    });

    await expect(api.login("wrong", "wrong")).rejects.toThrow(
      "Credenciales incorrectas o usuario inexistente",
    );
  });

  it("getAreas should fetch areas with credentials include", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => [{ id: 1, name: "Sistemas" }],
    });

    const result = await api.getAreas();

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("areas/"),
      expect.objectContaining({
        credentials: "include",
      }),
    );
    expect(result).toEqual([{ id: 1, name: "Sistemas" }]);
  });

  it("createTicket should send FormData with credentials include and without Content-Type header", async () => {
    const formData = new FormData();
    formData.append("titulo", "Mi ticket");

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ id: 1, titulo: "Mi ticket" }),
    });

    await api.createTicket(formData);

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("tickets/"),
      expect.objectContaining({
        credentials: "include",
        body: formData,
      }),
    );

    const headersArg = mockFetch.mock.calls[0][1].headers;
    expect(headersArg).not.toHaveProperty("Content-Type");
  });

  it("logout should clear legacy localStorage even if server call fails", async () => {
    localStorage.setItem("access_token", "token123");
    localStorage.setItem("refresh_token", "refresh123");

    mockFetch.mockRejectedValueOnce(new Error("Network error"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    await api.logout();

    expect(localStorage.getItem("access_token")).toBeNull();
    expect(localStorage.getItem("refresh_token")).toBeNull();
  });

  it("changePassword should send both passwords with credentials include", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ message: "Contraseña actualizada correctamente." }),
    });

    const result = await api.changePassword("vieja123", "nueva456");

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("auth/cambiar-password/"),
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ password_actual: "vieja123", password_nueva: "nueva456" }),
      }),
    );
    expect(result).toEqual({ message: "Contraseña actualizada correctamente." });
  });

  it("changePassword should throw the backend error message on failure", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: "La contraseña actual es incorrecta." }),
    });

    await expect(api.changePassword("mala", "nueva456")).rejects.toThrow(
      "La contraseña actual es incorrecta.",
    );
  });

  it("updateTicket should PATCH the ticket with credentials include", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 5, estado: "CERRADO" }),
    });

    const result = await api.updateTicket(5, { estado: "CERRADO" });

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("tickets/5/"),
      expect.objectContaining({
        method: "PATCH",
        credentials: "include",
        body: JSON.stringify({ estado: "CERRADO" }),
      }),
    );
    expect(result).toEqual({ id: 5, estado: "CERRADO" });
  });

  it("enviarRespuesta should POST the message to the ticket responder endpoint", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 201,
      json: async () => ({ id: 1, mensaje: "Hola" }),
    });

    const result = await api.enviarRespuesta(5, "Hola");

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("tickets/5/responder/"),
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ mensaje: "Hola" }),
      }),
    );
    expect(result).toEqual({ id: 1, mensaje: "Hola" });
  });

  it("enviarRespuesta should throw the backend error message on failure", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({ error: "El mensaje no puede estar vacío." }),
    });

    await expect(api.enviarRespuesta(5, "")).rejects.toThrow("El mensaje no puede estar vacío.");
  });

  it("getNotificaciones should fetch user notifications with credentials include", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => [{ id: 1, mensaje: "Notif 1", leida: false }],
    });

    const result = await api.getNotificaciones();
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("notificaciones/"),
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      }),
    );
    expect(result).toEqual([{ id: 1, mensaje: "Notif 1", leida: false }]);
  });

  it("marcarNotificacionLeida should PATCH the notification with leida: true", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 1, leida: true }),
    });

    const result = await api.marcarNotificacionLeida(1);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("notificaciones/1/"),
      expect.objectContaining({
        method: "PATCH",
        credentials: "include",
        body: JSON.stringify({ leida: true }),
      }),
    );
    expect(result).toEqual({ id: 1, leida: true });
  });

  it("marcarTodasNotificacionesLeidas should POST to marcar-todas-leidas endpoint", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ message: "Todas las notificaciones han sido marcadas como leídas." }),
    });

    const result = await api.marcarTodasNotificacionesLeidas();
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("notificaciones/marcar-todas-leidas/"),
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      }),
    );
    expect(result).toEqual({ message: "Todas las notificaciones han sido marcadas como leídas." });
  });

  it("getArticulos should fetch articulos with search parameter and credentials include", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => [{ id: 1, titulo: "Acceso SIU" }],
    });

    const result = await api.getArticulos("SIU");

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("articulos/?search=SIU"),
      expect.objectContaining({
        credentials: "include",
      }),
    );
    expect(result).toEqual([{ id: 1, titulo: "Acceso SIU" }]);
  });

  it("getArticulos should throw error when request fails", async () => {
    mockFetch.mockResolvedValueOnce({ ok: false, status: 500 });
    await expect(api.getArticulos()).rejects.toThrow(
      "No se pudieron cargar los artículos de la base de conocimiento",
    );
  });

  it("getArticulo should fetch single article detail", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 1, titulo: "Acceso SIU", visitas: 1241 }),
    });

    const result = await api.getArticulo(1);

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("articulos/1/"),
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      }),
    );
    expect(result).toEqual({ id: 1, titulo: "Acceso SIU", visitas: 1241 });
  });

  it("marcarLecturaArticulo should POST to /leer/ endpoint", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: 2, visitas: 981 }),
    });

    const result = await api.marcarLecturaArticulo(2);

    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining("articulos/2/leer/"),
      expect.objectContaining({
        method: "POST",
        credentials: "include",
      }),
    );
    expect(result).toEqual({ id: 2, visitas: 981 });
  });
});
