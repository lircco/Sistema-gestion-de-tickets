import React from "react";
import { Box, Typography } from "@mui/material";
import {
  computeAreaBreakdown,
  computeCategoriaBreakdown,
  computeStatusAndPriorityBreakdown,
} from "../../lib/utils";
import { estadoLabel } from "../../lib/estados";

const CATEGORY_HEX = ["#0a3d62", "#f5b400", "#10b981", "#ef4444", "#64748b", "#8b5cf6"];

const ROL_LABELS = {
  SUPERVISOR: "Supervisor",
  STAFF: "Staff de Área",
  ESTUDIANTE: "Estudiante",
};

function pct(count, total) {
  if (!total) return 0;
  return Math.round((count / total) * 100);
}

function PrintBarRow({ label, count, total, color }) {
  const percent = pct(count, total);
  return (
    <Box sx={{ mb: 1.1, "&:last-child": { mb: 0 } }}>
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          mb: 0.4,
        }}
      >
        <Typography sx={{ fontSize: 11, fontWeight: 600, color: "#1e293b" }}>{label}</Typography>
        <Typography sx={{ fontSize: 11, fontWeight: 700, color: "#0f172a" }}>
          {count}{" "}
          <Box component="span" sx={{ fontWeight: 500, color: "#64748b" }}>
            ({percent}%)
          </Box>
        </Typography>
      </Box>
      <Box
        sx={{
          width: "100%",
          height: 6,
          borderRadius: 99,
          bgcolor: "#e2e8f0",
          overflow: "hidden",
        }}
      >
        <Box
          sx={{
            width: `${percent}%`,
            height: "100%",
            bgcolor: color,
            borderRadius: 99,
          }}
        />
      </Box>
    </Box>
  );
}

function PrintKpiBox({ label, value, subtitle, accentColor }) {
  return (
    <Box
      sx={{
        border: "1px solid #cbd5e1",
        borderTop: `3px solid ${accentColor}`,
        borderRadius: 1.5,
        p: 1.4,
        bgcolor: "#ffffff",
      }}
    >
      <Typography
        sx={{
          fontSize: 9,
          fontWeight: 700,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          color: "#64748b",
          mb: 0.4,
        }}
      >
        {label}
      </Typography>
      <Typography sx={{ fontSize: 22, fontWeight: 800, color: "#0f172a", lineHeight: 1.15 }}>
        {value}
      </Typography>
      <Typography sx={{ fontSize: 10, fontWeight: 600, color: "#475569", mt: 0.35 }}>
        {subtitle}
      </Typography>
    </Box>
  );
}

export default function ReportsPrintSheet({
  tickets = [],
  totalTickets,
  avgLeadTime,
  cerrados,
  resolvedPercent,
  slaEnRiesgo,
  mejorArea,
  admin,
}) {
  const areaBreakdown = computeAreaBreakdown(tickets);
  const categoriaBreakdown = computeCategoriaBreakdown(tickets);
  const { status, priority } = computeStatusAndPriorityBreakdown(tickets);
  const ticketCount = tickets.length;

  const highPriorityPending = tickets
    .filter((t) => t.prioridad === "ALTA" && t.estado !== "CERRADO")
    .sort((a, b) => new Date(a.creado_el) - new Date(b.creado_el));

  const generatedAt = new Date().toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const issuerName =
    [admin?.first_name, admin?.last_name].filter(Boolean).join(" ") ||
    admin?.username ||
    "Panel de Gestión";
  const issuerRole = admin?.rol ? ROL_LABELS[admin.rol] || admin.rol : "";
  const scopeLabel =
    admin?.rol === "SUPERVISOR"
      ? "Vista global (todas las áreas)"
      : admin?.area_nombre
        ? `Área: ${admin.area_nombre}`
        : "Tickets visibles";

  return (
    <Box
      className="print-only print-report-sheet"
      data-testid="reports-print-sheet"
      sx={{ color: "#0f172a", bgcolor: "#ffffff" }}
    >
      {/* ENCABEZADO INSTITUCIONAL */}
      <Box
        sx={{
          bgcolor: "#0a3d62",
          color: "#ffffff",
          borderRadius: 2,
          overflow: "hidden",
          mb: 2.2,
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
              Reporte Ejecutivo de Gestión
            </Typography>
            <Typography sx={{ fontSize: 11, color: "#dbeafe", mt: 0.4 }}>
              Rendimiento operativo de Soporte Técnico Institucional (UnrafTickets)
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
              minWidth: 190,
            }}
          >
            <Typography sx={{ fontSize: 10, color: "#e2e8f0" }}>
              <strong>Emitido:</strong> {generatedAt}
            </Typography>
            <Typography sx={{ fontSize: 10, color: "#e2e8f0", mt: 0.25 }}>
              <strong>Responsable:</strong> {issuerName}
              {issuerRole ? ` (${issuerRole})` : ""}
            </Typography>
            <Typography sx={{ fontSize: 10, color: "#e2e8f0", mt: 0.25 }}>
              <strong>Alcance:</strong> {scopeLabel}
            </Typography>
          </Box>
        </Box>
        <Box sx={{ height: 4, bgcolor: "#f5b400" }} />
      </Box>

      {/* INDICADORES CLAVE */}
      <Box className="print-section" sx={{ mb: 2.2 }}>
        <Typography
          sx={{
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: 0.6,
            textTransform: "uppercase",
            color: "#0a3d62",
            mb: 1,
          }}
        >
          1. Indicadores Clave
        </Typography>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 1.4,
          }}
        >
          <PrintKpiBox
            label="Tickets Totales"
            value={totalTickets}
            subtitle={`${status.ABIERTO} ab. · ${status.EN_PROGRESO} en proc. · ${cerrados} cerr.`}
            accentColor="#0a3d62"
          />
          <PrintKpiBox
            label="Tasa de Resolución"
            value={`${resolvedPercent}%`}
            subtitle={`${cerrados} de ${totalTickets} resueltos`}
            accentColor="#10b981"
          />
          <PrintKpiBox
            label="Lead Time Promedio"
            value={avgLeadTime === null ? "Sin datos" : `${avgLeadTime.toFixed(1)}h`}
            subtitle={avgLeadTime === null ? "Sin tickets cerrados" : "Tiempo medio de resolución"}
            accentColor="#2563eb"
          />
          <PrintKpiBox
            label="SLA en Riesgo"
            value={slaEnRiesgo}
            subtitle={slaEnRiesgo > 0 ? "Prioridad alta sin cerrar" : "Sin alertas activas"}
            accentColor={slaEnRiesgo > 0 ? "#ef4444" : "#10b981"}
          />
        </Box>
      </Box>

      {/* ESTADO Y PRIORIDAD (2 COLUMNAS) */}
      <Box
        className="print-section"
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(2, 1fr)",
          gap: 1.8,
          mb: 2.2,
        }}
      >
        <Box sx={{ border: "1px solid #cbd5e1", borderRadius: 1.5, p: 1.6, bgcolor: "#ffffff" }}>
          <Typography
            sx={{
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: 0.4,
              textTransform: "uppercase",
              color: "#0a3d62",
              mb: 1.2,
            }}
          >
            2. Desglose por Estado
          </Typography>
          <PrintBarRow
            label="Abiertos"
            count={status.ABIERTO}
            total={ticketCount}
            color="#3b82f6"
          />
          <PrintBarRow
            label="En Progreso"
            count={status.EN_PROGRESO}
            total={ticketCount}
            color="#f59e0b"
          />
          <PrintBarRow
            label="Cerrados"
            count={status.CERRADO}
            total={ticketCount}
            color="#10b981"
          />
        </Box>

        <Box sx={{ border: "1px solid #cbd5e1", borderRadius: 1.5, p: 1.6, bgcolor: "#ffffff" }}>
          <Typography
            sx={{
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: 0.4,
              textTransform: "uppercase",
              color: "#0a3d62",
              mb: 1.2,
            }}
          >
            3. Desglose por Prioridad
          </Typography>
          <PrintBarRow label="Alta" count={priority.ALTA} total={ticketCount} color="#ef4444" />
          <PrintBarRow label="Media" count={priority.MEDIA} total={ticketCount} color="#f59e0b" />
          <PrintBarRow label="Baja" count={priority.BAJA} total={ticketCount} color="#22c55e" />
        </Box>
      </Box>

      {/* RENDIMIENTO POR ÁREA */}
      <Box className="print-section" sx={{ mb: 2.2 }}>
        <Typography
          sx={{
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: 0.6,
            textTransform: "uppercase",
            color: "#0a3d62",
            mb: 1,
          }}
        >
          4. Rendimiento por Área Administrativa
        </Typography>

        {mejorArea && (
          <Box
            sx={{
              bgcolor: "#eff6ff",
              border: "1px solid #bfdbfe",
              borderLeft: "4px solid #0a3d62",
              borderRadius: 1,
              px: 1.5,
              py: 1,
              mb: 1.2,
            }}
          >
            <Typography sx={{ fontSize: 11, fontWeight: 700, color: "#0a3d62" }}>
              Área Destacada: {mejorArea.area}
            </Typography>
            <Typography sx={{ fontSize: 10.5, color: "#1e3a8a" }}>
              Mayor volumen de resolución ({mejorArea.count}{" "}
              {mejorArea.count === 1 ? "ticket cerrado" : "tickets cerrados"}) con un tiempo
              promedio de {mejorArea.hours.toFixed(1)}h.
            </Typography>
          </Box>
        )}

        {areaBreakdown.length === 0 ? (
          <Typography sx={{ fontSize: 11, color: "#64748b", fontStyle: "italic" }}>
            No hay tickets registrados para mostrar métricas por área.
          </Typography>
        ) : (
          <Box
            component="table"
            className="print-table"
            sx={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 11,
              border: "1px solid #cbd5e1",
            }}
          >
            <thead>
              <tr>
                <th>Área</th>
                <th style={{ textAlign: "right" }}>Total</th>
                <th style={{ textAlign: "right" }}>Abiertos</th>
                <th style={{ textAlign: "right" }}>En Progreso</th>
                <th style={{ textAlign: "right" }}>Cerrados</th>
                <th style={{ textAlign: "right" }}>Lead Time Prom.</th>
              </tr>
            </thead>
            <tbody>
              {areaBreakdown.map((row) => (
                <tr key={row.area}>
                  <td style={{ fontWeight: 600 }}>{row.area}</td>
                  <td style={{ textAlign: "right", fontWeight: 700 }}>{row.total}</td>
                  <td style={{ textAlign: "right" }}>{row.abiertos}</td>
                  <td style={{ textAlign: "right" }}>{row.enProgreso}</td>
                  <td style={{ textAlign: "right" }}>{row.cerrados}</td>
                  <td style={{ textAlign: "right" }}>
                    {row.avgLeadTimeHours === null ? "—" : `${row.avgLeadTimeHours.toFixed(1)}h`}
                  </td>
                </tr>
              ))}
            </tbody>
          </Box>
        )}
      </Box>

      {/* DISTRIBUCIÓN POR CATEGORÍA */}
      <Box className="print-section" sx={{ mb: 2.2 }}>
        <Typography
          sx={{
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: 0.6,
            textTransform: "uppercase",
            color: "#0a3d62",
            mb: 1,
          }}
        >
          5. Consultas por Categoría
        </Typography>
        {categoriaBreakdown.length === 0 ? (
          <Typography sx={{ fontSize: 11, color: "#64748b", fontStyle: "italic" }}>
            Todavía no hay tickets registrados para calcular la distribución por categoría.
          </Typography>
        ) : (
          <Box
            component="table"
            className="print-table"
            sx={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 11,
              border: "1px solid #cbd5e1",
            }}
          >
            <thead>
              <tr>
                <th>Categoría</th>
                <th style={{ textAlign: "right", width: 80 }}>Tickets</th>
                <th style={{ textAlign: "right", width: 80 }}>Participación</th>
                <th style={{ width: "36%" }}>Proporción</th>
              </tr>
            </thead>
            <tbody>
              {categoriaBreakdown.map((row, idx) => {
                const color = CATEGORY_HEX[idx % CATEGORY_HEX.length];
                return (
                  <tr key={row.categoria}>
                    <td style={{ fontWeight: 600 }}>
                      <Box
                        component="span"
                        sx={{
                          display: "inline-block",
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          bgcolor: color,
                          mr: 1,
                          verticalAlign: "middle",
                        }}
                      />
                      {row.categoria}
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 700 }}>{row.count}</td>
                    <td style={{ textAlign: "right" }}>{row.percent}%</td>
                    <td>
                      <Box
                        sx={{
                          width: "100%",
                          height: 7,
                          borderRadius: 99,
                          bgcolor: "#e2e8f0",
                          overflow: "hidden",
                        }}
                      >
                        <Box
                          sx={{
                            width: `${row.percent}%`,
                            height: "100%",
                            bgcolor: color,
                            borderRadius: 99,
                          }}
                        />
                      </Box>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Box>
        )}
      </Box>

      {/* TICKETS DE PRIORIDAD ALTA PENDIENTES (SI EXISTEN) */}
      {highPriorityPending.length > 0 && (
        <Box className="print-section" sx={{ mb: 2.2 }}>
          <Typography
            sx={{
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: 0.6,
              textTransform: "uppercase",
              color: "#b91c1c",
              mb: 1,
            }}
          >
            6. Atención Prioritaria — Tickets de Prioridad Alta sin Cerrar (
            {highPriorityPending.length})
          </Typography>
          <Box
            component="table"
            className="print-table"
            sx={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 10.5,
              border: "1px solid #fecaca",
            }}
          >
            <thead>
              <tr>
                <th style={{ width: 52 }}>ID</th>
                <th>Asunto</th>
                <th>Área</th>
                <th style={{ width: 95 }}>Estado</th>
                <th style={{ textAlign: "right", width: 85 }}>Creado</th>
              </tr>
            </thead>
            <tbody>
              {highPriorityPending.slice(0, 10).map((t) => (
                <tr key={t.id}>
                  <td style={{ fontWeight: 700 }}>#{t.id}</td>
                  <td>{t.titulo}</td>
                  <td>{t.area_nombre || "—"}</td>
                  <td>{estadoLabel(t.estado)}</td>
                  <td style={{ textAlign: "right" }}>
                    {t.creado_el ? new Date(t.creado_el).toLocaleDateString("es-AR") : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </Box>
          {highPriorityPending.length > 10 && (
            <Typography sx={{ fontSize: 10, color: "#64748b", mt: 0.6 }}>
              Mostrando los 10 tickets más antiguos de {highPriorityPending.length} pendientes de
              prioridad alta.
            </Typography>
          )}
        </Box>
      )}

      {/* PIE DE PÁGINA */}
      <Box
        sx={{
          mt: 2.5,
          pt: 1.2,
          borderTop: "1px solid #cbd5e1",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Typography sx={{ fontSize: 9.5, color: "#64748b" }}>
          UnrafTickets · Sistema de Gestión de Soporte Técnico Institucional
        </Typography>
        <Typography sx={{ fontSize: 9.5, color: "#64748b" }}>
          Documento informativo generado el {generatedAt}
        </Typography>
      </Box>
    </Box>
  );
}
