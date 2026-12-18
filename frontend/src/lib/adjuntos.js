function extractBasename(pathOrUrl) {
  if (!pathOrUrl || pathOrUrl === "null") return "Adjunto";
  const raw = String(pathOrUrl).split("?")[0];
  const parts = raw.split("/");
  const last = parts[parts.length - 1] || raw;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

export function getTicketAdjuntos(ticket) {
  if (!ticket) return [];
  if (Array.isArray(ticket.adjuntos) && ticket.adjuntos.length > 0) {
    return ticket.adjuntos;
  }
  if (
    ticket.archivo_adjunto &&
    ticket.archivo_adjunto !== "null" &&
    ticket.archivo_adjunto !== ""
  ) {
    return [
      {
        id: null,
        nombre_original: extractBasename(ticket.archivo_adjunto),
        tamano: null,
      },
    ];
  }
  return [];
}

export function formatFileSize(bytes) {
  if (bytes == null || Number.isNaN(Number(bytes)) || Number(bytes) <= 0) return "";
  const n = Number(bytes);
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}
