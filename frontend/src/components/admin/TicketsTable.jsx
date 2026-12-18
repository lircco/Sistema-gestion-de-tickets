import React, { useMemo, useState } from "react";
import {
  Stack,
  Typography,
  Paper,
  TextField,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  InputAdornment,
  Menu,
  MenuItem,
  useMediaQuery,
} from "@mui/material";
import { SearchOutlined, KeyboardArrowDownOutlined, AttachFileOutlined } from "@mui/icons-material";
import { subDays } from "date-fns";
import { filterTickets } from "../../lib/utils";
import { api } from "../../lib/api";
import { getTicketAdjuntos } from "../../lib/adjuntos";
import { ESTADO_LABELS } from "../../lib/estados";
import { StatusBadge, PriorityBadge } from "../shared/Badges";
import TicketMobileCard from "../shared/TicketMobileCard";

const FECHA_OPTIONS = [
  { key: "", label: "Todas" },
  { key: "7", label: "Últimos 7 días" },
  { key: "30", label: "Últimos 30 días" },
  { key: "90", label: "Últimos 90 días" },
];

export default function TicketsTable({ tickets, onOpenTicket, admin }) {
  const isSmall = useMediaQuery("(max-width:599.95px)");
  const [search, setSearch] = useState("");
  const [categoriaFilter, setCategoriaFilter] = useState("");
  const [estadoFilter, setEstadoFilter] = useState("");
  const [fechaFilter, setFechaFilter] = useState("");
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [openMenu, setOpenMenu] = useState(null);

  const categorias = useMemo(
    () => [...new Set(tickets.map((t) => t.categoria_nombre).filter(Boolean))],
    [tickets],
  );

  const handleOpenMenu = (menu) => (e) => {
    setMenuAnchor(e.currentTarget);
    setOpenMenu(menu);
  };
  const handleCloseMenu = () => {
    setMenuAnchor(null);
    setOpenMenu(null);
  };

  let visibleTickets = filterTickets(tickets, search);
  if (categoriaFilter)
    visibleTickets = visibleTickets.filter((t) => t.categoria_nombre === categoriaFilter);
  if (estadoFilter) visibleTickets = visibleTickets.filter((t) => t.estado === estadoFilter);
  if (fechaFilter) {
    const since = subDays(new Date(), Number(fechaFilter));
    visibleTickets = visibleTickets.filter((t) => new Date(t.creado_el) >= since);
  }

  const fechaLabel = FECHA_OPTIONS.find((o) => o.key === fechaFilter)?.label;

  return (
    <Stack spacing={3}>
      <Typography variant="h5">Lista de Tickets</Typography>
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, minWidth: 0 }}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} sx={{ mb: 2 }}>
          <TextField
            placeholder="Buscar por ID, título o descripción..."
            size="small"
            fullWidth
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchOutlined sx={{ color: "#9aa4b2" }} />
                </InputAdornment>
              ),
            }}
          />
          <Stack
            direction="row"
            useFlexGap
            spacing={1}
            sx={{ flexShrink: 0, flexWrap: "wrap", rowGap: 1 }}
          >
            <Button
              variant={categoriaFilter ? "contained" : "outlined"}
              size="small"
              endIcon={<KeyboardArrowDownOutlined />}
              onClick={handleOpenMenu("categoria")}
            >
              {categoriaFilter || "Categoría"}
            </Button>
            <Button
              variant={estadoFilter ? "contained" : "outlined"}
              size="small"
              endIcon={<KeyboardArrowDownOutlined />}
              onClick={handleOpenMenu("estado")}
            >
              {estadoFilter ? ESTADO_LABELS[estadoFilter] : "Estado"}
            </Button>
            <Button
              variant={fechaFilter ? "contained" : "outlined"}
              size="small"
              endIcon={<KeyboardArrowDownOutlined />}
              onClick={handleOpenMenu("fechas")}
            >
              {fechaFilter ? fechaLabel : "Fechas"}
            </Button>

            <Menu anchorEl={menuAnchor} open={openMenu === "categoria"} onClose={handleCloseMenu}>
              <MenuItem
                selected={!categoriaFilter}
                onClick={() => {
                  setCategoriaFilter("");
                  handleCloseMenu();
                }}
              >
                Todas
              </MenuItem>
              {categorias.map((c) => (
                <MenuItem
                  key={c}
                  selected={categoriaFilter === c}
                  onClick={() => {
                    setCategoriaFilter(c);
                    handleCloseMenu();
                  }}
                >
                  {c}
                </MenuItem>
              ))}
            </Menu>

            <Menu anchorEl={menuAnchor} open={openMenu === "estado"} onClose={handleCloseMenu}>
              <MenuItem
                selected={!estadoFilter}
                onClick={() => {
                  setEstadoFilter("");
                  handleCloseMenu();
                }}
              >
                Todos
              </MenuItem>
              {Object.entries(ESTADO_LABELS).map(([value, label]) => (
                <MenuItem
                  key={value}
                  selected={estadoFilter === value}
                  onClick={() => {
                    setEstadoFilter(value);
                    handleCloseMenu();
                  }}
                >
                  {label}
                </MenuItem>
              ))}
            </Menu>

            <Menu anchorEl={menuAnchor} open={openMenu === "fechas"} onClose={handleCloseMenu}>
              {FECHA_OPTIONS.map((o) => (
                <MenuItem
                  key={o.key}
                  selected={fechaFilter === o.key}
                  onClick={() => {
                    setFechaFilter(o.key);
                    handleCloseMenu();
                  }}
                >
                  {o.label}
                </MenuItem>
              ))}
            </Menu>
          </Stack>
        </Stack>
        {isSmall ? (
          <Stack spacing={1.5}>
            {visibleTickets.map((r) => (
              <TicketMobileCard
                key={r.id}
                ticket={r}
                onClick={onOpenTicket}
                showStatus
                showPriority
                showDate
                showAttachment
                showArea={admin?.rol === "SUPERVISOR"}
              />
            ))}
          </Stack>
        ) : (
          <TableContainer sx={{ overflowX: "auto" }}>
            <Table size="small" sx={{ minWidth: 720 }}>
              <TableHead>
                <TableRow>
                  {["ID", "TÍTULO", "CATEGORÍA", "ESTADO", "PRIORIDAD", "FECHA"].map((h) => (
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
                {visibleTickets.map((r) => (
                  <TableRow
                    key={r.id}
                    hover
                    onClick={() => onOpenTicket(r)}
                    sx={{ cursor: "pointer" }}
                  >
                    <TableCell sx={{ fontWeight: 700 }}>#{r.id}</TableCell>
                    <TableCell>
                      <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{r.titulo}</Typography>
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
                      {r.categoria_nombre}
                      {admin?.rol === "SUPERVISOR" && r.area_nombre && (
                        <Typography
                          variant="body2"
                          color="text.secondary"
                          sx={{ fontSize: 11, mt: 0.5 }}
                        >
                          Área: {r.area_nombre}
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={r.estado} />
                    </TableCell>
                    <TableCell>
                      <PriorityBadge priority={r.prioridad} />
                    </TableCell>
                    <TableCell>{new Date(r.creado_el).toLocaleDateString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <Typography sx={{ fontSize: 12, color: "text.secondary", mt: 2 }}>
          Mostrando {visibleTickets.length} tickets
        </Typography>
      </Paper>
    </Stack>
  );
}
