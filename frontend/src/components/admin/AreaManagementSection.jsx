import React from "react";
import {
  Stack,
  Box,
  Typography,
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Divider,
  LinearProgress,
  useMediaQuery,
} from "@mui/material";
import { PriorityBadge } from "../shared/Badges";
import TicketMobileCard from "../shared/TicketMobileCard";
import { toneSx } from "../../lib/tones";

export default function AreaManagementSection({ tickets = [], admin, onOpenTicket }) {
  const isSmall = useMediaQuery("(max-width:599.95px)");
  const pendingTickets = tickets.filter((t) => t.estado === "ABIERTO");
  const inProgressTickets = tickets.filter((t) => t.estado === "EN_PROGRESO");
  const activeTickets = [...pendingTickets, ...inProgressTickets].sort(
    (a, b) => new Date(b.creado_el) - new Date(a.creado_el),
  );

  return (
    <Stack spacing={3}>
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          justifyContent: "space-between",
          alignItems: { xs: "flex-start", sm: "flex-start" },
          gap: 1.5,
        }}
      >
        <Box>
          <Typography variant="h4" sx={{ fontSize: { xs: "1.5rem", sm: "2.125rem" } }}>
            Gestión de Áreas
          </Typography>
          <Typography sx={{ color: "text.secondary" }}>
            Cola de trabajo del departamento:{" "}
            <Box component="span" sx={{ color: "primary.main", fontWeight: 700 }}>
              {admin?.area_nombre || "Mi Área"}
            </Box>
          </Typography>
        </Box>
        <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: "wrap", flexShrink: 0 }}>
          <Chip
            label={`${pendingTickets.length} Pendientes`}
            sx={[toneSx("amber"), { fontWeight: 600 }]}
          />
          <Chip
            label={`${inProgressTickets.length} En Proceso`}
            sx={[toneSx("blue"), { fontWeight: 600 }]}
          />
        </Stack>
      </Box>

      <Stack direction={{ xs: "column", md: "row" }} spacing={2.5}>
        <Stack spacing={2.5} sx={{ width: { xs: "100%", md: 260 }, flexShrink: 0 }}>
          <Paper sx={{ p: 2.5 }}>
            <Typography sx={{ fontWeight: 700, mb: 2 }}>Filtros Activos</Typography>
            <Stack spacing={1}>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  p: 1.2,
                  borderRadius: 1.5,
                  bgcolor: "action.selected",
                  border: 1,
                  borderColor: "primary.main",
                }}
              >
                <Typography sx={{ fontSize: 13, fontWeight: 700 }}>Cola Principal</Typography>
                <Chip
                  size="small"
                  label={activeTickets.length}
                  sx={{
                    bgcolor: "primary.main",
                    color: "primary.contrastText",
                    fontWeight: 700,
                    height: 22,
                  }}
                />
              </Box>
            </Stack>
            <Divider sx={{ my: 2 }} />
            <Typography sx={{ fontSize: 11, color: "text.secondary", fontWeight: 700, mb: 1 }}>
              {admin?.rol === "SUPERVISOR" ? "ESTADO DE LAS ÁREAS" : "ESTADO DEL ÁREA"}
            </Typography>
            <Stack spacing={1.5}>
              {(() => {
                if (admin?.rol !== "SUPERVISOR") {
                  const cap = Math.round((tickets.length / 100) * 100);
                  return (
                    <Box>
                      <Chip
                        size="small"
                        label={`CAPACIDAD: ${cap}%`}
                        sx={[toneSx("amber"), { mb: 1 }]}
                      />
                      <LinearProgress
                        variant="determinate"
                        value={Math.min(cap, 100)}
                        sx={{ height: 6, borderRadius: 3 }}
                      />
                    </Box>
                  );
                }

                const areas = {};
                tickets.forEach((t) => {
                  const areaName = t.area_nombre || "Sin Área";
                  areas[areaName] = (areas[areaName] || 0) + 1;
                });

                return Object.entries(areas).map(([name, count]) => {
                  const cap = Math.round((count / 100) * 100);
                  return (
                    <Box key={name}>
                      <Typography
                        sx={{ fontSize: 12, fontWeight: 600, mb: 0.5, color: "text.primary" }}
                      >
                        {name}
                      </Typography>
                      <Chip
                        size="small"
                        label={`CAPACIDAD: ${cap}%`}
                        sx={[toneSx("amber"), { mb: 1 }]}
                      />
                      <LinearProgress
                        variant="determinate"
                        value={Math.min(cap, 100)}
                        sx={{ height: 6, borderRadius: 3 }}
                      />
                    </Box>
                  );
                });
              })()}
            </Stack>
          </Paper>
          <Paper sx={{ p: 3, bgcolor: "primary.main", color: "primary.contrastText" }}>
            <Typography sx={{ fontWeight: 700, mb: 1 }}>💡 Protocolo de Área</Typography>
            <Typography sx={{ fontSize: 13, opacity: 0.9 }}>
              Recuerda actualizar el estado de los tickets cuando empieces a trabajar en ellos.
            </Typography>
          </Paper>
        </Stack>

        <Paper sx={{ flex: 1, minWidth: 0, p: { xs: 2, sm: 2.5 } }}>
          <Stack
            direction="row"
            sx={{ justifyContent: "space-between", alignItems: "center", mb: 2 }}
          >
            <Typography sx={{ fontWeight: 700 }}>Tickets Pendientes de Atención</Typography>
          </Stack>
          {isSmall ? (
            activeTickets.length === 0 ? (
              <Typography
                sx={{ textAlign: "center", py: 3, color: "text.secondary", fontSize: 14 }}
              >
                No hay tickets pendientes en tu área.
              </Typography>
            ) : (
              <Stack spacing={1.5}>
                {activeTickets.map((r) => (
                  <TicketMobileCard
                    key={r.id}
                    ticket={r}
                    onClick={onOpenTicket}
                    showStatus={false}
                    showPriority
                    showDate
                    showSender
                    showArea={admin?.rol === "SUPERVISOR"}
                  />
                ))}
              </Stack>
            )
          ) : (
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    {["PRIORIDAD", "TICKET", "REMITENTE", "FECHA"].map((h) => (
                      <TableCell
                        key={h}
                        sx={{ color: "text.secondary", fontWeight: 700, fontSize: 11 }}
                      >
                        {h}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {activeTickets.map((r) => {
                    return (
                      <TableRow
                        key={r.id}
                        hover
                        onClick={() => onOpenTicket?.(r)}
                        sx={{ cursor: "pointer" }}
                      >
                        <TableCell>
                          <PriorityBadge priority={r.prioridad} />
                        </TableCell>
                        <TableCell>
                          <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{r.titulo}</Typography>
                          <Typography sx={{ fontSize: 11, color: "text.secondary" }}>
                            ID: #{r.id} | Cat: {r.categoria_nombre}
                            {admin?.rol === "SUPERVISOR" && r.area_nombre
                              ? ` | Area: ${r.area_nombre}`
                              : ""}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ fontSize: 13 }}>
                          {r.creado_por_nombre || r.creado_por_email}
                        </TableCell>
                        <TableCell sx={{ fontSize: 13, color: "text.secondary", fontWeight: 600 }}>
                          {new Date(r.creado_el).toLocaleDateString()}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {activeTickets.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        sx={{ textAlign: "center", py: 3, color: "text.secondary" }}
                      >
                        No hay tickets pendientes en tu área.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
      </Stack>
    </Stack>
  );
}
