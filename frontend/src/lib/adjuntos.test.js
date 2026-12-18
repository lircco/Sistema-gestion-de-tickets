import { describe, it, expect } from "vitest";
import { getTicketAdjuntos, formatFileSize } from "./adjuntos";

describe("adjuntos helper", () => {
  it("prioriza el arreglo normalizado ticket.adjuntos", () => {
    const ticket = {
      archivo_adjunto: "/media/tickets/adjuntos/viejo.png",
      adjuntos: [
        { id: 10, nombre_original: "captura.png", tamano: 2048 },
        { id: 11, nombre_original: "informe.pdf", tamano: 51200 },
      ],
    };
    expect(getTicketAdjuntos(ticket)).toEqual(ticket.adjuntos);
  });

  it("hace fallback a archivo_adjunto legado cuando adjuntos viene vacío", () => {
    const ticket = {
      archivo_adjunto: "/media/tickets/adjuntos/captura_error.png",
      adjuntos: [],
    };
    expect(getTicketAdjuntos(ticket)).toEqual([
      { id: null, nombre_original: "captura_error.png", tamano: null },
    ]);
  });

  it("devuelve arreglo vacío si el ticket no tiene adjuntos", () => {
    expect(getTicketAdjuntos({ archivo_adjunto: null, adjuntos: [] })).toEqual([]);
    expect(getTicketAdjuntos(null)).toEqual([]);
  });

  it("formatea tamaños en B, KB y MB", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2.0 KB");
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.0 MB");
    expect(formatFileSize(null)).toBe("");
  });
});
