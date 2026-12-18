import React from "react";
import {
  Stack,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Button,
  useMediaQuery,
} from "@mui/material";
import { AddCircleOutlined, AttachFileOutlined } from "@mui/icons-material";
import { api } from "../../lib/api";
import { getTicketAdjuntos } from "../../lib/adjuntos";
import { StatusBadge } from "../shared/Badges";
import TicketMobileCard from "../shared/TicketMobileCard";

export default function UserTicketsTable({ tickets, onOpenNew, onOpenTicket }) {
  const isSmall = useMediaQuery("(max-width:599.95px)");

  return (
    <Stack spacing={3}>
      <Stack
        direction="row"
        useFlexGap
        sx={{
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 1.5,
        }}
      >
        <Typography variant="h5">Mis Tickets</Typography>
        <Button variant="contained" startIcon={<AddCircleOutlined />} onClick={onOpenNew}>
          Nuevo Ticket
        </Button>
      </Stack>
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, minWidth: 0 }}>
        {isSmall ? (
          <Stack spacing={1.5}>
            {tickets.map((r) => (
              <TicketMobileCard
                key={r.id}
                ticket={r}
                onClick={onOpenTicket}
                showDescription
                showStatus
                showDate
                showAttachment
              />
            ))}
          </Stack>
        ) : (
          <TableContainer sx={{ overflowX: "auto" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  {["ID", "TÍTULO", "CATEGORÍA", "ESTADO", "FECHA"].map((h) => (
                    <TableCell
                      key={h}
                      sx={{ color: "text.secondary", fontWeight: 700, fontSize: 12 }}
                    >
                      {h}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {tickets.map((r) => (
                  <TableRow
                    key={r.id}
                    hover
                    onClick={() => onOpenTicket?.(r)}
                    sx={{ cursor: "pointer" }}
                  >
                    <TableCell sx={{ fontWeight: 700 }}>#{r.id}</TableCell>
                    <TableCell>
                      <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{r.titulo}</Typography>
                      <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
                        {r.descripcion}
                      </Typography>
                      {(() => {
                        const adjuntos = getTicketAdjuntos(r);
                        if (adjuntos.length === 0) return null;
                        return (
                          <Stack
                            direction="row"
                            spacing={0.5}
                            sx={{ mt: 0.8, flexWrap: "wrap", gap: 0.5 }}
                          >
                            {adjuntos.map((adj, idx) => (
                              <Chip
                                key={adj.id ?? `legacy-${idx}`}
                                size="small"
                                clickable
                                onClick={(e) => {
                                  e.stopPropagation();
                                  api
                                    .abrirAdjunto(r.id, adj.id)
                                    .catch(() => alert("No se pudo abrir el adjunto."));
                                }}
                                icon={<AttachFileOutlined sx={{ fontSize: 14 }} />}
                                label={adj.nombre_original || "Ver adjunto"}
                                sx={{ fontSize: 11, maxWidth: 200 }}
                              />
                            ))}
                          </Stack>
                        );
                      })()}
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
        {tickets.length === 0 && (
          <Typography sx={{ textAlign: "center", color: "text.secondary", py: 4 }}>
            No tenés tickets todavía. Creá uno nuevo.
          </Typography>
        )}
      </Paper>
    </Stack>
  );
}
