import React from "react";
import {
  Stack,
  Box,
  Typography,
  Paper,
  Avatar,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Link,
  useMediaQuery,
} from "@mui/material";
import { AddCircleOutlined, AssignmentOutlined, ArrowForward } from "@mui/icons-material";
import { StatusBadge } from "../shared/Badges";
import TicketMobileCard from "../shared/TicketMobileCard";

export default function UserHome({ user, tickets, onOpenNew, onGoTickets, onOpenTicket }) {
  const isSmall = useMediaQuery("(max-width:599.95px)");
  const firstName = user.name.split(" ")[0];

  let totalTime = 0;
  let count = 0;
  (tickets || []).forEach((t) => {
    if (t.respuestas && t.respuestas.length > 0) {
      const firstReply = t.respuestas.find((r) => r.autor_rol !== "ESTUDIANTE");
      if (firstReply) {
        const diff = new Date(firstReply.creado_el) - new Date(t.creado_el);
        if (diff > 0) {
          totalTime += diff;
          count++;
        }
      }
    }
  });

  let avgString = "N/A";
  if (count > 0) {
    const avgMs = totalTime / count;
    const avgHours = Math.floor(avgMs / (1000 * 60 * 60));
    const avgMins = Math.floor((avgMs % (1000 * 60 * 60)) / (1000 * 60));
    avgString = avgHours > 0 ? `${avgHours}h ${avgMins}m` : `${avgMins}m`;
  }

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" sx={{ fontSize: { xs: "1.5rem", sm: "2.125rem" } }}>
          ¡Hola, {firstName}! ¿En qué podemos ayudarte hoy?
        </Typography>
        <Typography sx={{ color: "text.secondary", mt: 0.5 }}>
          Bienvenido a la plataforma de gestión académica y técnica de UNRaf. Aquí puedes realizar
          trámites o reportar inconvenientes.
        </Typography>
      </Box>

      <Stack direction={{ xs: "column", md: "row" }} spacing={2.5}>
        <Paper
          onClick={onOpenNew}
          sx={{
            flex: 2,
            minWidth: 0,
            p: { xs: 2.5, sm: 3, md: 4 },
            bgcolor: "primary.main",
            color: "#fff",
            minHeight: { xs: "auto", md: 200 },
            backgroundImage: "linear-gradient(135deg, rgba(10,61,98,0.92), rgba(10,61,98,0.85))",
            cursor: "pointer",
          }}
        >
          <Avatar sx={{ bgcolor: "rgba(255,255,255,0.15)", mb: 2 }}>
            <AddCircleOutlined />
          </Avatar>
          <Typography variant="h5" sx={{ mb: 1 }}>
            Crear Nuevo Ticket
          </Typography>
          <Typography sx={{ opacity: 0.85, maxWidth: 420 }}>
            Inicia una nueva solicitud técnica o administrativa. El equipo correspondiente te
            contactará a la brevedad.
          </Typography>
        </Paper>

        <Paper
          onClick={onGoTickets}
          sx={{
            flex: 1,
            minWidth: 0,
            p: { xs: 2.5, sm: 3 },
            bgcolor: "secondary.main",
            color: "secondary.contrastText",
            minHeight: { xs: "auto", md: 200 },
            cursor: "pointer",
          }}
        >
          <Stack
            direction="row"
            sx={{ justifyContent: "space-between", alignItems: "flex-start", gap: 1, mb: 1 }}
          >
            <Typography variant="h5">Mis Trámites</Typography>
            <AssignmentOutlined sx={{ color: "rgba(0,0,0,0.4)", flexShrink: 0 }} />
          </Stack>
          <Typography sx={{ color: "rgba(0,0,0,0.7)", mb: 2 }}>
            Consulta el historial y seguimiento de tus solicitudes activas.
          </Typography>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", fontWeight: 700 }}>
            Ir al listado <ArrowForward fontSize="small" />
          </Stack>
        </Paper>
      </Stack>

      <Stack direction={{ xs: "column", md: "row" }} spacing={2.5}>
        <Paper sx={{ flex: 2, minWidth: 0, p: { xs: 2, md: 3 } }}>
          <Stack
            direction="row"
            sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: 2 }}
          >
            <Typography sx={{ fontWeight: 700 }}>Tickets Recientes</Typography>
            <Link component="button" onClick={onGoTickets} sx={{ fontSize: 13, flexShrink: 0 }}>
              Ver todos
            </Link>
          </Stack>
          {isSmall ? (
            <Stack spacing={1.5}>
              {tickets.slice(0, 5).map((r) => (
                <TicketMobileCard
                  key={r.id}
                  ticket={r}
                  onClick={onOpenTicket}
                  showDescription
                  showStatus
                  showDate
                />
              ))}
            </Stack>
          ) : (
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ color: "text.secondary", fontWeight: 600 }}>
                      ID / ASUNTO
                    </TableCell>
                    <TableCell sx={{ color: "text.secondary", fontWeight: 600 }}>
                      CATEGORÍA
                    </TableCell>
                    <TableCell sx={{ color: "text.secondary", fontWeight: 600 }}>ESTADO</TableCell>
                    <TableCell sx={{ color: "text.secondary", fontWeight: 600 }}>FECHA</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {tickets.slice(0, 5).map((r) => (
                    <TableRow
                      key={r.id}
                      hover
                      onClick={() => onOpenTicket?.(r)}
                      sx={{ cursor: "pointer" }}
                    >
                      <TableCell>
                        <Typography sx={{ fontSize: 14, fontWeight: 700 }}>
                          #{r.id} - {r.titulo}
                        </Typography>
                        <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
                          {r.descripcion}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip size="small" label={r.categoria_nombre} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={r.estado} />
                      </TableCell>
                      <TableCell sx={{ fontSize: 13 }}>
                        {new Date(r.creado_el).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>

        <Stack spacing={2.5} sx={{ flex: 1, minWidth: 0 }}>
          <Paper sx={{ p: { xs: 2, sm: 3 } }}>
            <Typography
              sx={{ fontSize: 12, color: "text.secondary", fontWeight: 600, letterSpacing: 0.5 }}
            >
              MIS TRÁMITES ACTIVOS
            </Typography>
            <Typography sx={{ fontSize: 36, fontWeight: 800, mt: 1 }}>
              {String(tickets.filter((t) => t.estado !== "CERRADO").length).padStart(2, "0")}
            </Typography>
            <Typography sx={{ fontSize: 12, color: "success.main", fontWeight: 600 }}>
              ↗ {tickets.filter((t) => t.estado === "CERRADO").length} resuelto(s)
            </Typography>
          </Paper>
          <Paper sx={{ p: { xs: 2, sm: 3 } }}>
            <Typography
              sx={{ fontSize: 12, color: "text.secondary", fontWeight: 600, letterSpacing: 0.5 }}
            >
              TIEMPO PROMEDIO DE RESPUESTA
            </Typography>
            <Typography sx={{ fontSize: 28, fontWeight: 800, mt: 1 }}>{avgString}</Typography>
            <Typography sx={{ fontSize: 11, color: "text.secondary" }}>
              Basado en el equipo de Atención al Alumno
            </Typography>
          </Paper>
        </Stack>
      </Stack>
    </Stack>
  );
}
