// Vacío = rutas relativas (mismo dominio que el frontend).
const API = import.meta.env.VITE_API_URL ?? "";
const BASE_URL = `${API}/api/`;

let refreshPromise = null;
let onSessionExpiredCallback = null;
let redirectHandler = (url) => {
  if (typeof window !== "undefined" && window.location) {
    try {
      window.location.assign(url);
    } catch {
      // jsdom no implementa navegación completa
    }
  }
};

export function setOnSessionExpired(callback) {
  onSessionExpiredCallback = callback;
}

export function setRedirectHandler(handler) {
  redirectHandler = handler;
}

function clearLegacyTokens() {
  try {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
  } catch {
    // Storage puede no estar disponible en entornos restringidos
  }
}

function handleSessionExpired(redirect = true) {
  clearLegacyTokens();
  onSessionExpiredCallback?.();
  if (redirect && typeof window !== "undefined" && window.location?.pathname !== "/login") {
    redirectHandler?.("/login");
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS", "TRACE"]);

function getCsrfToken() {
  if (typeof document === "undefined" || !document.cookie) return null;
  const match = document.cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("csrftoken="));
  return match ? decodeURIComponent(match.slice("csrftoken=".length)) : null;
}

function attachCsrfHeader(headers, method) {
  if (SAFE_METHODS.has(String(method || "GET").toUpperCase())) return;
  const csrf = getCsrfToken();
  if (csrf) {
    headers["X-CSRFToken"] = csrf;
  }
}

// Cola/mutex de refresh: si múltiples requests devuelven 401 a la vez, se dispara
// un único POST /api/token/refresh/ y todos esperan su resolución.
async function refreshSession() {
  if (!refreshPromise) {
    const headers = { "Content-Type": "application/json" };
    attachCsrfHeader(headers, "POST");
    refreshPromise = fetch(`${BASE_URL}token/refresh/`, {
      method: "POST",
      credentials: "include",
      headers,
      body: JSON.stringify({}),
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error("Sesión expirada");
        }
        return true;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

// Pedido autenticado a la API usando cookies HttpOnly (`credentials: "include"`).
// `body` puede ser un objeto (JSON) o un FormData (multipart).
// Si el servidor responde 401, renueva la sesión una única vez mediante refresh mutex y reintenta.
const authFetch = async (
  path,
  {
    method = "GET",
    body,
    _retry = false,
    skipAuthRefresh = false,
    skipSessionExpiredRedirect = false,
  } = {},
) => {
  const headers = {};
  attachCsrfHeader(headers, method);
  const init = { method, headers, credentials: "include" };

  if (body instanceof FormData) {
    init.body = body;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }

  const response = await fetch(`${BASE_URL}${path}`, init);

  if (response.status === 401 && !_retry && !skipAuthRefresh) {
    try {
      await refreshSession();
      return authFetch(path, {
        method,
        body,
        _retry: true,
        skipAuthRefresh: true,
        skipSessionExpiredRedirect,
      });
    } catch {
      handleSessionExpired(!skipSessionExpiredRedirect);
      return response;
    }
  }

  return response;
};

export const api = {
  login: async (username, password) => {
    const response = await fetch(`${BASE_URL}token/`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    if (!response.ok) {
      throw new Error("Credenciales incorrectas o usuario inexistente");
    }

    // Limpia tokens legados si quedaron de versiones anteriores.
    clearLegacyTokens();

    const profileResponse = await authFetch("me/", {
      skipAuthRefresh: true,
      skipSessionExpiredRedirect: true,
    });

    if (!profileResponse.ok) {
      throw new Error("Error al cargar el perfil del usuario");
    }

    return await profileResponse.json();
  },

  // 2. FUNCIÓN DE REGISTRO
  register: async (
    username,
    password,
    email,
    first_name,
    last_name,
    password_confirm,
    rol = "ESTUDIANTE",
    area = null,
    auth_code = "",
  ) => {
    const response = await fetch(`${BASE_URL}registro/`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username,
        password,
        email,
        first_name,
        last_name,
        password_confirm,
        rol,
        area,
        auth_code,
      }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      // DRF devuelve los errores de validación por campo: {"rol": ["..."], ...}
      const primerError = Object.values(errData)
        .flat()
        .find((m) => typeof m === "string");
      throw new Error(
        errData.detail || primerError || "Error al crear la cuenta. Intente con otro correo.",
      );
    }

    return await response.json();
  },

  // 3. BUSCAR ÁREAS (público: se usa también en el registro)
  getAreas: async () => {
    const response = await authFetch("areas/");
    if (!response.ok) throw new Error("No se pudieron cargar las áreas");
    return await response.json();
  },

  // 4. BUSCAR CATEGORÍAS
  getCategorias: async () => {
    const response = await authFetch("categorias/");
    if (!response.ok) throw new Error("No se pudieron cargar las categorías");
    return await response.json();
  },

  // 5. CREAR UN TICKET NUEVO (acepta FormData con archivos u objeto)
  createTicket: async (ticketData) => {
    const response = await authFetch("tickets/", { method: "POST", body: ticketData });
    if (!response.ok) {
      const errData = await response.json();
      console.error("Motivo del rechazo de Django:", errData);
      throw new Error(errData.detail || JSON.stringify(errData));
    }
    return await response.json();
  },

  // 6. BUSCAR MIS TICKETS
  // El backend pagina el listado: se recorren todas las páginas y se devuelve
  // la lista completa (máx. 100 tickets por pedido).
  getTickets: async () => {
    const tickets = [];
    for (let page = 1; ; page++) {
      const response = await authFetch(`tickets/?page=${page}&page_size=100`);
      if (!response.ok) throw new Error("Error al cargar los tickets");
      const data = await response.json();
      if (Array.isArray(data)) return data;
      tickets.push(...data.results);
      if (!data.next) return tickets;
    }
  },

  // 6b. ACTUALIZAR UN TICKET (Derivar / Cambiar Estado / Cerrar)
  updateTicket: async (id, data) => {
    const response = await authFetch(`tickets/${id}/`, { method: "PATCH", body: data });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(
        errData.detail || JSON.stringify(errData) || "No se pudo actualizar el ticket",
      );
    }
    return await response.json();
  },

  // 6b-bis. ELIMINAR UN TICKET (solo Supervisor)
  deleteTicket: async (id) => {
    const response = await authFetch(`tickets/${id}/`, { method: "DELETE" });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.detail || errData.error || "No se pudo eliminar el ticket");
    }
    return true;
  },

  // 6c. ENVIAR UNA RESPUESTA REAL A UN TICKET
  enviarRespuesta: async (id, mensaje) => {
    const response = await authFetch(`tickets/${id}/responder/`, {
      method: "POST",
      body: { mensaje },
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || "No se pudo enviar la respuesta");
    }
    return await response.json();
  },

  // 6d. ABRIR UN ADJUNTO DE UN TICKET (descarga con cookie HttpOnly como Blob y libera ObjectURL)
  abrirAdjunto: async (ticketId, adjuntoId = null) => {
    // La pestaña se abre antes del await para que el navegador no la bloquee como popup.
    const ventana = window.open("", "_blank");
    const path =
      adjuntoId != null
        ? `tickets/${ticketId}/adjuntos/${adjuntoId}/`
        : `tickets/${ticketId}/adjunto/`;
    try {
      const response = await authFetch(path);
      if (!response.ok) throw new Error("No se pudo abrir el adjunto");
      const url = URL.createObjectURL(await response.blob());
      if (ventana) ventana.location.href = url;
      else window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      ventana?.close();
      throw e;
    }
  },

  // 7. USUARIO ACTUAL
  getMe: async (options = {}) => {
    const response = await authFetch("me/", options);
    if (!response.ok) throw new Error("No se pudo cargar el usuario actual");
    return await response.json();
  },

  updateMe: async (data) => {
    const response = await authFetch("me/", { method: "PATCH", body: data });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error || "No se pudo actualizar el perfil");
    }
    return await response.json();
  },

  // 8. CERRAR SESIÓN
  logout: async () => {
    try {
      await authFetch("logout/", {
        method: "POST",
        skipAuthRefresh: true,
        skipSessionExpiredRedirect: true,
      });
    } catch (e) {
      console.error("Error al cerrar sesión en el servidor", e);
    } finally {
      clearLegacyTokens();
    }
  },

  // 9. ESTADÍSTICAS DE TICKETS
  getStats: async () => {
    const response = await authFetch("tickets/estadisticas/");
    if (!response.ok) throw new Error("No se pudieron cargar las estadísticas");
    return await response.json();
  },

  // --- RECUPERACIÓN DE CONTRASEÑA ---
  restablecerPassword: async (email, codigo, nueva_password) => {
    const response = await fetch(`${BASE_URL}auth/restablecer-password/`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, codigo, nueva_password }),
    });
    if (!response.ok) {
      const errData = await response.json();
      throw new Error(errData.error || errData.detail || "Error al restablecer la contrasena.");
    }
    return await response.json();
  },

  recuperarPassword: async (email) => {
    const response = await fetch(`${BASE_URL}auth/recuperar-password/`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email }),
    });

    if (!response.ok) {
      const errData = await response.json();
      throw new Error(errData.error || errData.detail || "Error al procesar la solicitud.");
    }
    return await response.json();
  },

  // --- CAMBIAR CONTRASEÑA (usuario ya logueado, desde su perfil) ---
  changePassword: async (passwordActual, passwordNueva) => {
    const response = await authFetch("auth/cambiar-password/", {
      method: "POST",
      body: { password_actual: passwordActual, password_nueva: passwordNueva },
    });
    if (!response.ok) {
      const errData = await response.json();
      throw new Error(errData.error || errData.detail || "No se pudo actualizar la contraseña.");
    }
    return await response.json();
  },

  // --- NOTIFICACIONES IN-APP ---
  getNotificaciones: async () => {
    const response = await authFetch("notificaciones/");
    if (!response.ok) throw new Error("No se pudieron cargar las notificaciones");
    return await response.json();
  },

  marcarNotificacionLeida: async (id) => {
    const response = await authFetch(`notificaciones/${id}/`, {
      method: "PATCH",
      body: { leida: true },
    });
    if (!response.ok) throw new Error("No se pudo marcar la notificación como leída");
    return await response.json();
  },

  marcarTodasNotificacionesLeidas: async () => {
    const response = await authFetch("notificaciones/marcar-todas-leidas/", { method: "POST" });
    if (!response.ok) {
      throw new Error("No se pudieron marcar todas las notificaciones como leídas");
    }
    return await response.json();
  },

  // 10. BASE DE CONOCIMIENTO (ARTÍCULOS)
  getArticulos: async (search = "") => {
    const query = search && search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    const response = await authFetch(`articulos/${query}`);
    if (!response.ok) {
      throw new Error("No se pudieron cargar los artículos de la base de conocimiento");
    }
    return await response.json();
  },

  getArticulo: async (id) => {
    const response = await authFetch(`articulos/${id}/`);
    if (!response.ok) {
      throw new Error("No se pudo cargar el artículo");
    }
    return await response.json();
  },

  marcarLecturaArticulo: async (id) => {
    const response = await authFetch(`articulos/${id}/leer/`, { method: "POST" });
    if (!response.ok) {
      throw new Error("No se pudo registrar la lectura del artículo");
    }
    return await response.json();
  },
};
