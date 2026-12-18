import React from "react";
import { Paper, Stack, Typography, Chip } from "@mui/material";
import { AttachFileOutlined } from "@mui/icons-material";
import { StatusBadge, PriorityBadge } from "./Badges";
import { api } from "../../lib/api";
import { getTicketAdjuntos } from "../../lib/adjuntos";

export default function TicketMobileCard({
  ticket,
  onClick,
  showDescription = false,
  showStatus = true,
  showPriority = false,
  showDate = true,
  showAttachment = false,
  showArea = false,
  showSender = false,
}) {
  const adjuntos = showAttachment ? getTicketAdjuntos(ticket) : [];
  const hasAttachment = adjuntos.length > 0;

  return (
    <Paper
      variant="outlined"
      data-testid={`ticket-mobile-card-${ticket.id}`}
      onClick={() => onClick?.(ticket)}
      sx={{
        p: 1.75,
        borderRadius: 2,
        cursor: onClick ? "pointer" : "default",
        minWidth: 0,
        transition: "border-color 0.15s, background-color 0.15s",
        "&:hover": onClick ? { borderColor: "primary.main", bgcolor: "action.hover" } : undefined,
      }}
    >
      <Stack spacing={1} sx={{ minWidth: 0 }}>
        <Stack
          direction="row"
          sx={{ justifyContent: "space-between", alignItems: "center", gap: 1 }}
        >
          <Typography sx={{ fontSize: 12, fontWeight: 700, color: "text.secondary" }}>
            #{ticket.id}
          </Typography>
          {showDate && ticket.creado_el && (
            <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
              {new Date(ticket.creado_el).toLocaleDateString()}
            </Typography>
          )}
        </Stack>

        <Typography
          sx={{
            fontSize: 14,
            fontWeight: 700,
            lineHeight: 1.3,
            overflowWrap: "anywhere",
          }}
        >
          {ticket.titulo}
        </Typography>

        {showDescription && ticket.descripcion && (
          <Typography
            sx={{
              fontSize: 12,
              color: "text.secondary",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              overflowWrap: "anywhere",
            }}
          >
            {ticket.descripcion}
          </Typography>
        )}

        {(showSender || (showArea && ticket.area_nombre)) && (
          <Stack spacing={0.25}>
            {showSender && (ticket.creado_por_nombre || ticket.creado_por_email) && (
              <Typography sx={{ fontSize: 12, color: "text.secondary", overflowWrap: "anywhere" }}>
                Remitente: {ticket.creado_por_nombre || ticket.creado_por_email}
              </Typography>
            )}
            {showArea && ticket.area_nombre && (
              <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
                Área: {ticket.area_nombre}
              </Typography>
            )}
          </Stack>
        )}

        {hasAttachment && (
          <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", gap: 0.5 }}>
            {adjuntos.map((adj, idx) => (
              <Chip
                key={adj.id ?? `legacy-${idx}`}
                size="small"
                clickable
                onClick={(e) => {
                  e.stopPropagation();
                  api
                    .abrirAdjunto(ticket.id, adj.id)
                    .catch(() => alert("No se pudo abrir el adjunto."));
                }}
                icon={<AttachFileOutlined sx={{ fontSize: 14 }} />}
                label={adj.nombre_original || "Ver adjunto"}
                sx={{ fontSize: 11, maxWidth: "100%" }}
              />
            ))}
          </Stack>
        )}

        <Stack
          direction="row"
          useFlexGap
          sx={{ flexWrap: "wrap", alignItems: "center", gap: 1, pt: 0.5 }}
        >
          {ticket.categoria_nombre && (
            <Chip size="small" label={ticket.categoria_nombre} sx={{ maxWidth: "100%" }} />
          )}
          {showStatus && ticket.estado && <StatusBadge status={ticket.estado} />}
          {showPriority && ticket.prioridad && <PriorityBadge priority={ticket.prioridad} />}
        </Stack>
      </Stack>
    </Paper>
  );
}
