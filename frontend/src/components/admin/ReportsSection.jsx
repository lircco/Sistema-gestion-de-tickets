import React, { useState } from "react";
import {
  Box,
  Stack,
  Typography,
  Button,
  Paper,
  LinearProgress,
  Snackbar,
  Alert,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { ReportKpi } from "../shared/ReportKpi";
import ReportsPrintSheet from "./ReportsPrintSheet";
import {
  computeAvgLeadTimeHours,
  computeLeadTimeByArea,
  computeCategoriaDistribution,
  computeSlaEnRiesgo,
  computeResolvedRate,
} from "../../lib/utils";

import { StatusBadge, PriorityBadge } from "../shared/Badges";
import { toneSx } from "../../lib/tones";

const CATEGORIA_COLORS = ["primary.main", "#f5b400", "#10b981", "#ef4444", "#6b7280", "#8b5cf6"];

export default function ReportsSection({ tickets = [], stats, admin }) {
  const [last30Active, setLast30Active] = useState(false);
  const [snackbarOpen, setSnackbarOpen] = useState(false);

  const handleLast30Click = () => {
    setLast30Active(true);
    setSnackbarOpen(true);
  };

  const totalTickets = stats?.total ?? tickets.length;
  const avgLeadTime = computeAvgLeadTimeHours(tickets);
  const { cerrados, percent: resolvedPercent } = computeResolvedRate(tickets);
  const slaEnRiesgo = computeSlaEnRiesgo(tickets);
  const leadTimeByArea = computeLeadTimeByArea(tickets);
  const categoriaDistribution = computeCategoriaDistribution(tickets);
  const maxAreaHours = Math.max(...leadTimeByArea.map((a) => a.hours), 1);

  let mejorArea = null;
  if (leadTimeByArea.length > 0) {
    mejorArea = [...leadTimeByArea].sort((a, b) => {
      if (a.count !== b.count) return b.count - a.count;
      return a.hours - b.hours;
    })[0];
  }

  return (
    <>
      <ReportsPrintSheet
        tickets={tickets}
        totalTickets={totalTickets}
        avgLeadTime={avgLeadTime}
        cerrados={cerrados}
        resolvedPercent={resolvedPercent}
        slaEnRiesgo={slaEnRiesgo}
        mejorArea={mejorArea}
        admin={admin}
      />
      <Stack spacing={3} className="no-print">
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "flex-start", sm: "center" },
            gap: 1.5,
          }}
        >
          <Box>
            <Typography variant="h5">Reportes de Gestión</Typography>
            <Typography sx={{ color: "text.secondary" }}>
              Monitoreo en tiempo real del rendimiento operativo de la UNRaf.
            </Typography>
          </Box>
          <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap", flexShrink: 0 }}>
            <Button variant={last30Active ? "contained" : "outlined"} onClick={handleLast30Click}>
              Últimos 30 días
            </Button>
            <Button variant="outlined" onClick={() => window.print()}>
              Exportar PDF
            </Button>
          </Stack>
        </Box>

        <Snackbar
          open={snackbarOpen}
          autoHideDuration={4000}
          onClose={() => setSnackbarOpen(false)}
        >
          <Alert severity="info" onClose={() => setSnackbarOpen(false)} sx={{ width: "100%" }}>
            Las estadísticas en tiempo real por rango de fechas requieren endpoints adicionales en
            el backend (ver issue #40).
          </Alert>
        </Snackbar>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(4, 1fr)" },
            gap: 2.5,
          }}
        >
          <ReportKpi
            color="primary.main"
            label="TICKETS TOTALES"
            value={totalTickets}
            delta={`${cerrados} cerrados`}
            deltaColor="text.secondary"
          />
          <ReportKpi
            color="primary.main"
            label="LEAD TIME PROMEDIO"
            value={avgLeadTime === null ? "Sin datos" : `${avgLeadTime.toFixed(1)}h`}
            delta={avgLeadTime === null ? "sin tickets cerrados" : "sobre tickets cerrados"}
            deltaColor="text.secondary"
          />
          <ReportKpi
            color="success.main"
            label="% RESUELTOS"
            value={`${resolvedPercent}%`}
            delta={`${cerrados}/${totalTickets}`}
            deltaColor="text.secondary"
          />
          <ReportKpi
            color={slaEnRiesgo > 0 ? "error.main" : "success.main"}
            label="SLA EN RIESGO"
            value={slaEnRiesgo}
            delta={slaEnRiesgo > 0 ? "! SLA vencido o próximo a vencer" : "OK"}
            deltaColor={slaEnRiesgo > 0 ? "error.main" : "success.main"}
          />
        </Box>

        <Stack direction={{ xs: "column", md: "row" }} spacing={2.5}>
          <Paper sx={{ flex: 1, minWidth: 0, p: { xs: 2, sm: 3 }, minHeight: 260 }}>
            <Typography sx={{ fontWeight: 700 }}>Eficiencia Operativa</Typography>
            <Typography sx={{ fontSize: 12, color: "text.secondary", mb: 2 }}>
              Lead Time (horas) por área administrativa, tickets cerrados
            </Typography>
            {leadTimeByArea.length === 0 ? (
              <Typography
                sx={{ fontSize: 13, color: "text.secondary", mt: 4, textAlign: "center" }}
              >
                Todavía no hay tickets cerrados para calcular el lead time por área.
              </Typography>
            ) : (
              <>
                {mejorArea && (
                  <Box sx={[toneSx("blue"), { mb: 2, p: 1.5, borderRadius: 1 }]}>
                    <Typography sx={{ fontSize: 13, color: "inherit", fontWeight: 600 }}>
                      Área Destacada: {mejorArea.area}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: "inherit" }}>
                      Resolvió la mayor cantidad de tickets ({mejorArea.count}) con un promedio de{" "}
                      {mejorArea.hours.toFixed(1)}h.
                    </Typography>
                  </Box>
                )}
                <Box sx={{ overflowX: "auto", pb: 0.5 }}>
                  <Box sx={{ minWidth: Math.max(leadTimeByArea.length * 72, 220), pt: 3 }}>
                    <Stack direction="row" spacing={2} sx={{ alignItems: "flex-end", height: 140 }}>
                      {leadTimeByArea.map((a, i) => (
                        <Box
                          key={a.area}
                          title={`${a.area}: ${a.hours.toFixed(1)}h (${a.count} tickets)`}
                          sx={(theme) => ({
                            flex: 1,
                            minWidth: 44,
                            height: Math.max((a.hours / maxAreaHours) * 140, 6),
                            bgcolor: alpha(theme.palette.primary.main, Math.min(0.4 + i * 0.1, 1)),
                            borderRadius: 1,
                            position: "relative",
                          })}
                        >
                          <Typography
                            sx={{
                              position: "absolute",
                              top: -20,
                              left: 0,
                              width: "100%",
                              textAlign: "center",
                              fontSize: 10,
                              color: "text.secondary",
                              fontWeight: 700,
                            }}
                          >
                            {a.count}t
                          </Typography>
                        </Box>
                      ))}
                    </Stack>
                    <Stack
                      direction="row"
                      spacing={2}
                      sx={{ mt: 1, justifyContent: "space-between" }}
                    >
                      {leadTimeByArea.map((a) => (
                        <Typography
                          key={a.area}
                          sx={{
                            fontSize: 11,
                            color: "text.secondary",
                            flex: 1,
                            minWidth: 44,
                            textAlign: "center",
                            lineHeight: 1.2,
                            overflowWrap: "anywhere",
                          }}
                        >
                          {a.area}
                        </Typography>
                      ))}
                    </Stack>
                  </Box>
                </Box>
              </>
            )}
          </Paper>
          <Paper sx={{ flex: 1, minWidth: 0, p: { xs: 2, sm: 3 }, minHeight: 260 }}>
            <Typography sx={{ fontWeight: 700 }}>Consultas por Categoría</Typography>
            <Typography sx={{ fontSize: 12, color: "text.secondary", mb: 2 }}>
              Distribución porcentual de tickets
            </Typography>
            {categoriaDistribution.length === 0 ? (
              <Typography
                sx={{ fontSize: 13, color: "text.secondary", mt: 4, textAlign: "center" }}
              >
                Todavía no hay tickets para calcular la distribución.
              </Typography>
            ) : (
              <Stack spacing={1.2} sx={{ mt: 2 }}>
                {categoriaDistribution.map((r, i) => (
                  <Box key={r.categoria}>
                    <Stack direction="row" sx={{ justifyContent: "space-between", mb: 0.5 }}>
                      <Typography sx={{ fontSize: 13 }}>● {r.categoria}</Typography>
                      <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{r.percent}%</Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      value={r.percent}
                      sx={{
                        height: 6,
                        borderRadius: 3,
                        "& .MuiLinearProgress-bar": {
                          bgcolor: CATEGORIA_COLORS[i % CATEGORIA_COLORS.length],
                        },
                      }}
                    />
                  </Box>
                ))}
              </Stack>
            )}
          </Paper>
        </Stack>
      </Stack>
    </>
  );
}
