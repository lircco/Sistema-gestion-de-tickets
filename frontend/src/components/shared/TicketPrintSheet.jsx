import React from "react";
import { Box, Typography } from "@mui/material";
import { estadoLabel } from "../../lib/estados";
import { getTicketAdjuntos } from "../../lib/adjuntos";

const ROL_LABELS = {
  ESTUDIANTE: "Estudiante",
  STAFF: "Staff de Área",
  SUPERVISOR: "Supervisor",
};

const STATUS_STYLES = {
  ABIERTO: { bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe" },
  EN_PROGRESO: { bg: "#fffbeb", color: "#b45309", border: "#fde68a" },
  CERRADO: { bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" },
};

const PRIORITY_STYLES = {
  ALTA: { bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" },
  MEDIA: { bg: "#fffbeb", color: "#b45309", border: "#fde68a" },
  BAJA: { bg: "#f0fdf4", color: "#15803d", border: "#bbf7d0" },
};

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function PrintMetaBox({ label, value, subtitle, accentColor }) {
  return (
    <Box
      sx={{
        border: "1px solid #cbd5e1",
        borderTop: `3px solid ${accentColor}`,
        borderRadius: 1.5,
        p: 1.2,
        bgcolor: "#ffffff",
        minWidth: 0,
      }}
    >
      <Typography
        sx={{
          fontSize: 8.5,
          fontWeight: 700,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          color: "#64748b",
          mb: 0.35,
        }}
      >
        {label}
      </Typography>
      <Typography
        sx={{
          fontSize: 13,
          fontWeight: 800,
          color: "#0f172a",
          lineHeight: 1.25,
          overflowWrap: "anywhere",
        }}
      >
        {value}
      </Typography>
      {subtitle && (
        <Typography
          sx={{
            fontSize: 9.5,
            fontWeight: 500,
            color: "#475569",
            mt: 0.3,
            overflowWrap: "anywhere",
          }}
        >
          {subtitle}
        </Typography>
      )}
    </Box>
  );
}

function PrintKeyValue({ label, value }) {
  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        gap: 1.5,
        py: 0.55,
        borderBottom: "1px solid #f1f5f9",
        "&:last-child": { borderBottom: "none", pb: 0 },
      }}
    >
      <Typography sx={{ fontSize: 10.5, fontWeight: 600, color: "#64748b", flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography
        sx={{
          fontSize: 10.5,
          fontWeight: 600,
          color: "#0f172a",
          textAlign: "right",
          overflowWrap: "anywhere",
        }}
      >
        {value || "—"}
      </Typography>
    </Box>
  );
}

function PrintPill({ label, style }) {
  return (
    <Box
      component="span"
      sx={{
        display: "inline-block",
        px: 1.1,
        py: 0.25,
        borderRadius: 99,
        fontSize: 9.5,
        fontWeight: 700,
        letterSpacing: 0.4,
        textTransform: "uppercase",
        bgcolor: style.bg,
        color: style.color,
        border: `1px solid ${style.border}`,
      }}
    >
      {label}
    </Box>
  );
}

export default function TicketPrintSheet({ ticket, viewer }) {
  if (!ticket) return null;

  const solicitanteNombre =
    [ticket.creado_por_first_name, ticket.creado_por_last_name].filter(Boolean).join(" ") ||
    viewer?.name ||
    ticket.creado_por_nombre ||
    "—";

  const respuestas = ticket.respuestas || [];
  const totalInteracciones = 1 + respuestas.length;
  const adjuntos = getTicketAdjuntos(ticket);
  const adjuntoNombres = adjuntos.map((a) => a.nombre_original).filter(Boolean);
  const adjuntoNombre = adjuntoNombres.length > 0 ? adjuntoNombres.join(", ") : null;

  const intervencionesStaff = respuestas
    .filter((r) => r.autor_rol === "STAFF" || r.autor_rol === "SUPERVISOR")
    .reduce((acc, r) => {
      if (!acc.some((item) => item.nombre === r.autor_nombre)) {
        acc.push({
          nombre: r.autor_nombre,
          rol: ROL_LABELS[r.autor_rol] || r.autor_rol,
          dni: r.autor_dni,
        });
      }
      return acc;
    }, []);

  const generatedAt = formatDateTime(new Date());
  const createdAt = formatDateTime(ticket.creado_el);
  const updatedAt = formatDateTime(ticket.actualizado_el || ticket.creado_el);

  const viewerName =
    [viewer?.first_name, viewer?.last_name].filter(Boolean).join(" ") ||
    viewer?.name ||
    viewer?.username ||
    solicitanteNombre;
  const viewerRole = viewer?.rol ? ROL_LABELS[viewer.rol] || viewer.rol : "";

  const statusStyle = STATUS_STYLES[ticket.estado] || STATUS_STYLES.ABIERTO;
  const priorityStyle = PRIORITY_STYLES[ticket.prioridad] || PRIORITY_STYLES.MEDIA;

  let sectionNumber = 2;
  const staffSectionNum = intervencionesStaff.length > 0 ? ++sectionNumber : null;
  const descriptionSectionNum = ++sectionNumber;
  const historySectionNum = ++sectionNumber;

  return (
    <Box
      className="print-only print-report-sheet"
      data-testid="ticket-print-sheet"
      sx={{ color: "#0f172a", bgcolor: "#ffffff" }}
    >
      {/* ENCABEZADO INSTITUCIONAL */}
      <Box
        sx={{
          bgcolor: "#0a3d62",
          color: "#ffffff",
          borderRadius: 2,
          overflow: "hidden",
          mb: 2,
        }}
      >
        <Box
          sx={{
            px: 2.5,
            py: 2,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 2,
          }}
        >
          <Box>
            <Typography
              sx={{
                fontSize: 9.5,
                fontWeight: 700,
                letterSpacing: 1.5,
                textTransform: "uppercase",
                color: "#f5b400",
                mb: 0.4,
              }}
            >
              UNRaf · Universidad Nacional de Rafaela
            </Typography>
            <Typography sx={{ fontSize: 20, fontWeight: 800, lineHeight: 1.15, color: "#ffffff" }}>
              Comprobante de Ticket #{ticket.id}
            </Typography>
            <Typography sx={{ fontSize: 11, color: "#dbeafe", mt: 0.4 }}>
              Sistema de Gestión de Soporte Técnico Institucional (UnrafTickets)
            </Typography>
          </Box>
          <Box
            sx={{
              textAlign: "right",
              bgcolor: "rgba(255,255,255,0.1)",
              border: "1px solid rgba(255,255,255,0.18)",
              borderRadius: 1.5,
              px: 1.5,
              py: 1,
              minWidth: 195,
            }}
          >
            <Typography sx={{ fontSize: 10, color: "#e2e8f0" }}>
              <strong>Emitido:</strong> {generatedAt}
            </Typography>
            <Typography sx={{ fontSize: 10, color: "#e2e8f0", mt: 0.25 }}>
              <strong>Emitido por:</strong> {viewerName}
              {viewerRole ? ` (${viewerRole})` : ""}
            </Typography>
            <Typography sx={{ fontSize: 10, color: "#e2e8f0", mt: 0.25 }}>
              <strong>Creado:</strong> {createdAt}
            </Typography>
          </Box>
        </Box>
        <Box sx={{ height: 4, bgcolor: "#f5b400" }} />
      </Box>

      {/* ASUNTO Y ESTADOS */}
      <Box
        className="print-section"
        sx={{
          border: "1px solid #cbd5e1",
          borderLeft: "4px solid #0a3d62",
          borderRadius: 1.5,
          p: 1.6,
          mb: 1.8,
          bgcolor: "#f8fafc",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 2,
        }}
      >
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography
            sx={{
              fontSize: 9,
              fontWeight: 700,
              letterSpacing: 0.6,
              textTransform: "uppercase",
              color: "#64748b",
              mb: 0.35,
            }}
          >
            Asunto de la Solicitud
          </Typography>
          <Typography
            sx={{
              fontSize: 15,
              fontWeight: 800,
              color: "#0f172a",
              lineHeight: 1.25,
              overflowWrap: "anywhere",
            }}
          >
            {ticket.titulo}
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 0.8, flexShrink: 0, alignItems: "center", pt: 0.4 }}>
          <PrintPill label={estadoLabel(ticket.estado)} style={statusStyle} />
          <PrintPill label={`Prioridad ${ticket.prioridad || "MEDIA"}`} style={priorityStyle} />
        </Box>
      </Box>

      {/* RESUMEN RÁPIDO (4 TARJETAS) */}
      <Box
        className="print-section"
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 1.2,
          mb: 2,
        }}
      >
        <PrintMetaBox
          label="Área Responsable"
          value={ticket.area_nombre || "Sin asignar"}
          subtitle="Área de gestión"
          accentColor="#0a3d62"
        />
        <PrintMetaBox
          label="Categoría"
          value={ticket.categoria_nombre || "General"}
          subtitle="Clasificación"
          accentColor="#2563eb"
        />
        <PrintMetaBox
          label="Interacciones"
          value={`${totalInteracciones} ${totalInteracciones === 1 ? "mensaje" : "mensajes"}`}
          subtitle={`${respuestas.length} ${respuestas.length === 1 ? "respuesta" : "respuestas"}`}
          accentColor="#10b981"
        />
        <PrintMetaBox
          label="Archivo Adjunto"
          value={
            adjuntoNombres.length === 0
              ? "Sin adjunto"
              : adjuntoNombres.length === 1
                ? "Incluido"
                : `${adjuntoNombres.length} archivos`
          }
          subtitle={adjuntoNombre || "No se adjuntaron archivos"}
          accentColor="#f5b400"
        />
      </Box>

      {/* DATOS DEL SOLICITANTE Y GESTIÓN (2 COLUMNAS) */}
      <Box
        className="print-section"
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(2, 1fr)",
          gap: 1.8,
          mb: 2,
        }}
      >
        <Box sx={{ border: "1px solid #cbd5e1", borderRadius: 1.5, p: 1.5, bgcolor: "#ffffff" }}>
          <Typography
            sx={{
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: 0.5,
              textTransform: "uppercase",
              color: "#0a3d62",
              mb: 0.9,
            }}
          >
            1. Datos del Solicitante
          </Typography>
          <PrintKeyValue label="Nombre y Apellido" value={solicitanteNombre} />
          <PrintKeyValue label="Usuario" value={ticket.creado_por_nombre || "—"} />
          <PrintKeyValue
            label="Rol"
            value={ROL_LABELS[ticket.creado_por_rol] || ticket.creado_por_rol || "Estudiante"}
          />
          <PrintKeyValue label="DNI" value={ticket.creado_por_dni || "No registrado"} />
          <PrintKeyValue label="Email" value={ticket.creado_por_email || "—"} />
        </Box>

        <Box sx={{ border: "1px solid #cbd5e1", borderRadius: 1.5, p: 1.5, bgcolor: "#ffffff" }}>
          <Typography
            sx={{
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: 0.5,
              textTransform: "uppercase",
              color: "#0a3d62",
              mb: 0.9,
            }}
          >
            2. Gestión y Trazabilidad
          </Typography>
          <PrintKeyValue label="Estado actual" value={estadoLabel(ticket.estado)} />
          <PrintKeyValue label="Prioridad" value={ticket.prioridad || "MEDIA"} />
          <PrintKeyValue label="Área asignada" value={ticket.area_nombre || "—"} />
          <PrintKeyValue label="Categoría" value={ticket.categoria_nombre || "—"} />
          <PrintKeyValue label="Última actualización" value={updatedAt} />
        </Box>
      </Box>

      {/* PERSONAL DE STAFF INTERVINIENTE (SI EXISTE) */}
      {intervencionesStaff.length > 0 && (
        <Box className="print-section" sx={{ mb: 2 }}>
          <Typography
            sx={{
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: 0.5,
              textTransform: "uppercase",
              color: "#0a3d62",
              mb: 0.9,
            }}
          >
            {staffSectionNum}. Personal de Staff Interviniente
          </Typography>
          <Box
            component="table"
            className="print-table"
            sx={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 10.5,
              border: "1px solid #cbd5e1",
            }}
          >
            <thead>
              <tr>
                <th>Nombre y Apellido</th>
                <th>Rol</th>
                <th style={{ textAlign: "right" }}>DNI</th>
              </tr>
            </thead>
            <tbody>
              {intervencionesStaff.map((staff) => (
                <tr key={`${staff.nombre}-${staff.rol}`}>
                  <td style={{ fontWeight: 600 }}>{staff.nombre}</td>
                  <td>{staff.rol}</td>
                  <td style={{ textAlign: "right" }}>{staff.dni || "No registrado"}</td>
                </tr>
              ))}
            </tbody>
          </Box>
        </Box>
      )}

      {/* DESCRIPCIÓN INICIAL */}
      <Box className="print-section" sx={{ mb: 2 }}>
        <Typography
          sx={{
            fontSize: 10.5,
            fontWeight: 800,
            letterSpacing: 0.5,
            textTransform: "uppercase",
            color: "#0a3d62",
            mb: 0.9,
          }}
        >
          {descriptionSectionNum}. Descripción Inicial de la Solicitud
        </Typography>
        <Box
          sx={{
            border: "1px solid #cbd5e1",
            borderLeft: "3px solid #0a3d62",
            borderRadius: 1.5,
            p: 1.5,
            bgcolor: "#ffffff",
          }}
        >
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              mb: 0.8,
              pb: 0.6,
              borderBottom: "1px solid #f1f5f9",
            }}
          >
            <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: "#0a3d62" }}>
              {solicitanteNombre}{" "}
              <Box component="span" sx={{ fontWeight: 500, color: "#64748b" }}>
                · Solicitante
              </Box>
            </Typography>
            <Typography sx={{ fontSize: 9.5, color: "#64748b" }}>{createdAt}</Typography>
          </Box>
          <Typography
            sx={{
              fontSize: 11,
              color: "#1e293b",
              lineHeight: 1.55,
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
            }}
          >
            {ticket.descripcion}
          </Typography>
          {adjuntoNombre && (
            <Box
              sx={{
                mt: 1.1,
                pt: 0.8,
                borderTop: "1px dashed #cbd5e1",
                fontSize: 10,
                color: "#334155",
              }}
            >
              <strong>Adjunto registrado:</strong> {adjuntoNombre}
            </Box>
          )}
        </Box>
      </Box>

      {/* HISTORIAL DE CONVERSACIÓN */}
      <Box sx={{ mb: 2 }}>
        <Typography
          sx={{
            fontSize: 10.5,
            fontWeight: 800,
            letterSpacing: 0.5,
            textTransform: "uppercase",
            color: "#0a3d62",
            mb: 0.9,
          }}
        >
          {historySectionNum}. Historial de Conversación ({respuestas.length})
        </Typography>

        {respuestas.length === 0 ? (
          <Box
            className="print-section"
            sx={{
              border: "1px solid #e2e8f0",
              borderRadius: 1.5,
              p: 1.4,
              bgcolor: "#f8fafc",
            }}
          >
            <Typography sx={{ fontSize: 10.5, color: "#64748b", fontStyle: "italic" }}>
              Todavía no se registran respuestas de seguimiento en este ticket.
            </Typography>
          </Box>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.1 }}>
            {respuestas.map((r) => {
              const isSupervisorMsg = r.autor_rol === "SUPERVISOR";
              const isStaffMsg = r.autor_rol === "STAFF";
              const accent = isSupervisorMsg ? "#2563eb" : isStaffMsg ? "#10b981" : "#0a3d62";
              const headerBg = isSupervisorMsg ? "#eff6ff" : isStaffMsg ? "#ecfdf5" : "#f8fafc";
              const roleLabel = ROL_LABELS[r.autor_rol] || r.autor_rol || "Usuario";

              return (
                <Box
                  key={r.id}
                  className="print-section"
                  sx={{
                    border: "1px solid #cbd5e1",
                    borderLeft: `3px solid ${accent}`,
                    borderRadius: 1.5,
                    overflow: "hidden",
                    bgcolor: "#ffffff",
                  }}
                >
                  <Box
                    sx={{
                      px: 1.4,
                      py: 0.7,
                      bgcolor: headerBg,
                      borderBottom: "1px solid #e2e8f0",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 1,
                    }}
                  >
                    <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: "#0f172a" }}>
                      {r.autor_nombre}{" "}
                      <Box component="span" sx={{ fontWeight: 600, color: accent }}>
                        ({roleLabel})
                      </Box>
                    </Typography>
                    <Typography sx={{ fontSize: 9.5, color: "#64748b", flexShrink: 0 }}>
                      {formatDateTime(r.creado_el)}
                    </Typography>
                  </Box>
                  <Typography
                    sx={{
                      px: 1.4,
                      py: 1,
                      fontSize: 10.8,
                      color: "#1e293b",
                      lineHeight: 1.5,
                      whiteSpace: "pre-wrap",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {r.mensaje}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        )}

        {ticket.estado === "CERRADO" && (
          <Box
            className="print-section"
            sx={{
              mt: 1.2,
              px: 1.4,
              py: 0.9,
              borderRadius: 1,
              bgcolor: "#ecfdf5",
              border: "1px solid #a7f3d0",
              borderLeft: "4px solid #047857",
            }}
          >
            <Typography sx={{ fontSize: 10, fontWeight: 700, color: "#047857" }}>
              Ticket cerrado · La conversación quedó en modo solo lectura.
            </Typography>
          </Box>
        )}
      </Box>

      {/* PIE DE PÁGINA */}
      <Box
        sx={{
          mt: 2.2,
          pt: 1.1,
          borderTop: "1px solid #cbd5e1",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Typography sx={{ fontSize: 9.5, color: "#64748b" }}>
          UnrafTickets · Comprobante de Ticket #{ticket.id}
        </Typography>
        <Typography sx={{ fontSize: 9.5, color: "#64748b" }}>
          Documento informativo generado el {generatedAt}
        </Typography>
      </Box>
    </Box>
  );
}
