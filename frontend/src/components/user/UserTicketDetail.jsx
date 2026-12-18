import React, { useState } from "react";
import { useParams } from "react-router-dom";
import {
  Stack,
  Box,
  IconButton,
  Typography,
  Chip,
  Paper,
  Divider,
  TextField,
  Button,
} from "@mui/material";
import { ArrowBack, AttachFileOutlined, SendOutlined, PrintOutlined } from "@mui/icons-material";
import DetailRow from "../shared/DetailRow";
import ChatBubble from "../shared/ChatBubble";
import ClosedChatNotice from "../shared/ClosedChatNotice";
import TicketPrintSheet from "../shared/TicketPrintSheet";
import usePolling from "../../hooks/use-polling";

const CHAT_POLL_MS = 5000;
const CLOSED_POLL_MS = 15000;

import { api } from "../../lib/api";
import { getTicketAdjuntos, formatFileSize } from "../../lib/adjuntos";
import { etiquetaAutorMensaje } from "../../lib/utils";
import { estadoLabel } from "../../lib/estados";
import { StatusBadge, PriorityBadge } from "../shared/Badges";
export default function UserTicketDetail({ tickets, user, onBack, onTicketUpdated }) {
  const { id } = useParams();
  const ticket = (tickets || []).find((t) => String(t.id) === String(id));
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const isClosed = ticket?.estado === "CERRADO";

  // Trae mensajes nuevos (y cambios de estado) sin recargar la página mientras el
  // ticket esté abierto. Si está cerrado se consulta más espaciado, por si lo reabren.
  usePolling(onTicketUpdated, isClosed ? CLOSED_POLL_MS : CHAT_POLL_MS, Boolean(ticket));

  const handleSend = async () => {
    if (!reply.trim() || !ticket || isClosed) return;
    setSending(true);
    setSendError("");
    try {
      await api.enviarRespuesta(ticket.id, reply.trim());
      setReply("");
      await onTicketUpdated?.();
    } catch (error) {
      setSendError(error.message || "No se pudo enviar el mensaje.");
    } finally {
      setSending(false);
    }
  };

  if (!ticket) {
    return (
      <Stack spacing={2}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
          <IconButton onClick={onBack}>
            <ArrowBack />
          </IconButton>
          <Typography variant="h5">Ticket no encontrado</Typography>
        </Stack>
      </Stack>
    );
  }

  const solicitanteNombre =
    [ticket.creado_por_first_name, ticket.creado_por_last_name].filter(Boolean).join(" ") ||
    user?.name ||
    ticket.creado_por_nombre;

  return (
    <Stack spacing={2.5}>
      <TicketPrintSheet ticket={ticket} viewer={{ ...user, rol: user?.rol || "ESTUDIANTE" }} />

      <Stack
        className="no-print"
        direction={{ xs: "column", sm: "row" }}
        spacing={1.5}
        sx={{ alignItems: { xs: "stretch", sm: "center" } }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", flex: 1, minWidth: 0 }}>
          <IconButton onClick={onBack} className="no-print" sx={{ flexShrink: 0 }}>
            <ArrowBack />
          </IconButton>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontSize: 12, color: "text.secondary", fontWeight: 600 }}>
              #{ticket.id} · Creado el {new Date(ticket.creado_el).toLocaleString()}
            </Typography>
            <Typography
              variant="h5"
              sx={{
                fontSize: { xs: "1.2rem", sm: "1.5rem" },
                overflowWrap: "anywhere",
              }}
            >
              {ticket.titulo}
            </Typography>
          </Box>
        </Stack>
        <Stack
          direction="row"
          spacing={1}
          sx={{
            alignItems: "center",
            justifyContent: { xs: "space-between", sm: "flex-end" },
            flexShrink: 0,
            pl: { xs: 6.5, sm: 0 },
          }}
        >
          <StatusBadge status={ticket.estado} pill />
          <IconButton
            size="small"
            onClick={() => window.print()}
            title="Imprimir ticket"
            className="no-print"
          >
            <PrintOutlined fontSize="small" />
          </IconButton>
        </Stack>
      </Stack>

      <Stack className="no-print" direction={{ xs: "column", lg: "row" }} spacing={2.5}>
        <Paper
          sx={{
            p: { xs: 2, sm: 2.5 },
            width: { xs: "100%", lg: 280 },
            flexShrink: 0,
            height: "fit-content",
            minWidth: 0,
          }}
        >
          <Typography sx={{ fontWeight: 700, mb: 1.5 }}>Detalle del ticket</Typography>
          <DetailRow label="Categoría" value={ticket.categoria_nombre} />
          <DetailRow label="Área" value={ticket.area_nombre} />
          <DetailRow label="DNI Solicitante" value={ticket.creado_por_dni || "—"} />
          <DetailRow label="Prioridad" value={ticket.prioridad} />
          <DetailRow label="Estado" value={estadoLabel(ticket.estado).toUpperCase()} />
          {(() => {
            const adjuntos = getTicketAdjuntos(ticket);
            if (adjuntos.length === 0) return null;
            return (
              <>
                <Divider sx={{ my: 1.5 }} />
                <Typography sx={{ fontSize: 12, fontWeight: 700, mb: 1 }}>
                  Adjuntos ({adjuntos.length})
                </Typography>
                <Stack spacing={0.75}>
                  {adjuntos.map((adj, idx) => {
                    const size = formatFileSize(adj.tamano);
                    const label = size ? `${adj.nombre_original} (${size})` : adj.nombre_original;
                    return (
                      <Chip
                        key={adj.id ?? `legacy-${idx}`}
                        size="small"
                        clickable
                        onClick={() => {
                          api
                            .abrirAdjunto(ticket.id, adj.id)
                            .catch(() => alert("No se pudo abrir el adjunto."));
                        }}
                        icon={<AttachFileOutlined sx={{ fontSize: 14 }} />}
                        label={label}
                        title={label}
                        sx={{ fontSize: 11, justifyContent: "flex-start", maxWidth: "100%" }}
                      />
                    );
                  })}
                </Stack>
              </>
            );
          })()}
        </Paper>

        <Paper sx={{ flex: 1, p: { xs: 2, md: 3 }, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 700, mb: 2 }}>Conversación con el staff</Typography>
          <Stack spacing={1.5}>
            <ChatBubble mine author={solicitanteNombre} date={ticket.creado_el}>
              {ticket.descripcion}
            </ChatBubble>
            {(ticket.respuestas || []).map((r) => {
              const isMine = r.autor_rol === "ESTUDIANTE";
              return (
                <ChatBubble
                  key={r.id}
                  mine={isMine}
                  author={etiquetaAutorMensaje(r)}
                  date={r.creado_el}
                >
                  {r.mensaje}
                </ChatBubble>
              );
            })}
          </Stack>

          {!(ticket.respuestas && ticket.respuestas.length > 0) && !isClosed && (
            <Typography sx={{ fontSize: 12, color: "text.secondary", mt: 2 }}>
              El staff del area todavia no respondio este ticket.
            </Typography>
          )}

          <Box className="no-print">
            <Divider sx={{ my: 2 }} />

            {isClosed ? (
              <ClosedChatNotice />
            ) : (
              <>
                <TextField
                  placeholder="Escribí un mensaje de seguimiento para el staff..."
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  multiline
                  minRows={3}
                  fullWidth
                  disabled={sending}
                />
                {sendError && (
                  <Typography sx={{ fontSize: 12, color: "error.main", mt: 1 }}>
                    {sendError}
                  </Typography>
                )}
                <Stack direction="row" sx={{ justifyContent: "flex-end", mt: 1.5 }}>
                  <Button
                    variant="contained"
                    endIcon={<SendOutlined />}
                    onClick={handleSend}
                    disabled={sending || !reply.trim()}
                    sx={{ width: { xs: "100%", sm: "auto" } }}
                  >
                    {sending ? "Enviando..." : "Enviar Mensaje"}
                  </Button>
                </Stack>
              </>
            )}
          </Box>
        </Paper>
      </Stack>
    </Stack>
  );
}
