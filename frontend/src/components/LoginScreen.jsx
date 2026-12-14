import React, { useState, useEffect } from "react";
import {
  Box,
  Card,
  Stack,
  Typography,
  TextField,
  Button,
  Link,
  IconButton,
  InputAdornment,
  Avatar,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Tooltip,
} from "@mui/material";
import {
  MailOutlined,
  VisibilityOff,
  Person,
  AdminPanelSettings,
  VisibilityOutlined,
  SchoolOutlined,
  DarkModeOutlined,
  LightModeOutlined,
  SupportAgentOutlined,
  Close,
} from "@mui/icons-material";
import { api } from "../lib/api";

function RoleCard({ active, onClick, icon, label }) {
  return (
    <Box
      role="button"
      aria-label={label}
      data-testid={`role-${label.toLowerCase()}`}
      onClick={onClick}
      sx={{
        flex: 1,
        minWidth: 0,
        cursor: "pointer",
        border: "2px solid",
        borderColor: active ? "primary.main" : "divider",
        bgcolor: active ? "action.selected" : "background.paper",
        borderRadius: 2,
        py: { xs: 1.2, sm: 1.8 },
        px: 0.5,
        textAlign: "center",
        transition: "all .2s",
        "&:hover": { borderColor: "primary.main" },
      }}
    >
      <Box sx={{ color: active ? "primary.main" : "text.secondary", mb: 0.3 }}>{icon}</Box>
      <Typography
        sx={{ fontSize: 13, fontWeight: 600, color: active ? "primary.main" : "text.primary" }}
      >
        {label}
      </Typography>
    </Box>
  );
}

export default function LoginScreen({ onLoginSuccess, mode, onToggleMode }) {
  const [tab, setTab] = useState(0);
  const [role, setRole] = useState("alumno");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [show, setShow] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [areas, setAreas] = useState([]);
  const [selectedArea, setSelectedArea] = useState("");
  const [authCode, setAuthCode] = useState("");
  useEffect(() => {
    // Only fetch if tab === 1 and role === "staff" to avoid unnecessary calls? Actually, just fetch them.
    api
      .getAreas()
      .then(setAreas)
      .catch(() => {});
  }, []);

  const [loading, setLoading] = useState(false);

  const resetFormFields = () => {
    setError("");
    setSuccess("");
    setUsername("");
    setEmail("");
    setPassword("");
    setConfirm("");
    setFirstName("");
    setLastName("");
    setAuthCode("");
    setSelectedArea("");
  };

  const handleTabChange = (newTab) => {
    setTab(newTab);
    // Las cuentas de Admin (supervisor) las crea un administrador: no se registran desde acá.
    if (newTab === 1 && role === "admin") setRole("alumno");
    resetFormFields();
  };

  const handleRoleChange = (newRole) => {
    setRole(newRole);
    resetFormFields();
  };
  // NUEVOS ESTADOS: Para controlar el flujo del cartel flotante de recuperación
  const [openModal, setOpenModal] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [isSent, setIsSent] = useState(false);
  const [recoveryError, setRecoveryError] = useState("");
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);

  // ESTADO: Para el modal de contacto
  const [contactOpen, setContactOpen] = useState(false);

  // Funciones para abrir y cerrar el cartel de recuperación
  const handleOpenModal = (e) => {
    e.preventDefault(); // Evita que recargue la página al clickear el Link
    setOpenModal(true);
    setIsSent(false);
    setRecoveryEmail("");
    setRecoveryError("");
    setRecoveryCode("");
    setNewPassword("");
    setConfirmNewPassword("");
    setIsSuccess(false);
  };

  const handleCloseModal = () => {
    setOpenModal(false);
    setRecoveryError("");
    setRecoveryCode("");
    setNewPassword("");
    setConfirmNewPassword("");
    setIsSuccess(false);
  };

  const handleOpenContact = (e) => {
    e.preventDefault();
    setContactOpen(true);
  };

  const handleCloseContact = () => {
    setContactOpen(false);
  };

  const handleVerifyCode = async (e) => {
    e.preventDefault();
    setRecoveryError("");

    if (newPassword !== confirmNewPassword) {
      setRecoveryError("Las contraseñas no coinciden.");
      return;
    }

    if (recoveryCode && newPassword) {
      setRecoveryLoading(true);
      try {
        await api.restablecerPassword(recoveryEmail, recoveryCode, newPassword);
        setIsSuccess(true);
      } catch (err) {
        setRecoveryError(err.message || "Hubo un error al restablecer la contraseña.");
      } finally {
        setRecoveryLoading(false);
      }
    }
  };

  const handleSendRecovery = async (e) => {
    e.preventDefault();
    setRecoveryError("");

    if (recoveryEmail) {
      setRecoveryLoading(true);
      try {
        // Llamamos a la API real pasándole el email que escribió el usuario
        await api.recuperarPassword(recoveryEmail);

        // Si Django responde un 200 OK, pasamos a la pantalla verde
        setIsSent(true);
      } catch (err) {
        setRecoveryError(err.message || "Hubo un error al procesar la solicitud.");
      } finally {
        setRecoveryLoading(false);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (tab === 0) {
      // Login flow
      setLoading(true);
      try {
        const usernameToLogin =
          role === "admin" || role === "staff" ? username.trim() : email.trim();

        if (!usernameToLogin) {
          setError(
            role === "admin" || role === "staff"
              ? "Por favor ingrese su nombre de usuario"
              : "Por favor ingrese su email",
          );
          setLoading(false);
          return;
        }

        const user = await api.login(usernameToLogin, password);
        onLoginSuccess(user);
      } catch (err) {
        setError(err.message || "Error al iniciar sesión");
      } finally {
        setLoading(false);
      }
      return;
    }

    // Registration flow (unchanged)
    if (!firstName || !lastName || !email || !password || !confirm) {
      setError("Por favor complete todos los campos");
      return;
    }
    if (password !== confirm) {
      setError("Las contraseñas no coinciden");
      return;
    }
    setLoading(true);
    try {
      const rolBackend =
        role === "admin" ? "SUPERVISOR" : role === "staff" ? "STAFF" : "ESTUDIANTE";
      const areaToRegister = role === "staff" ? selectedArea : null;
      await api.register(
        email.split("@")[0],
        password,
        email,
        firstName,
        lastName,
        confirm,
        rolBackend,
        areaToRegister,
        authCode,
      );
      setSuccess("¡Registro exitoso! Iniciando sesión...");
      const loggedUser = await api.login(email.split("@")[0], password);
      setTimeout(() => onLoginSuccess(loggedUser), 1000);
    } catch (err) {
      setError(err.message || "Error al registrarse");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        px: { xs: 1.5, sm: 2 },
        pt: { xs: 8, sm: 3 },
        pb: { xs: 3, sm: 3 },
        background: (theme) =>
          theme.palette.mode === "dark"
            ? "linear-gradient(135deg,#0f172a 0%,#0f172a 55%,#172033 55%,#172033 100%)"
            : "linear-gradient(135deg,#fafbfc 0%,#fafbfc 55%,#eef2f7 55%,#eef2f7 100%)",
      }}
    >
      {onToggleMode && (
        <Tooltip title={mode === "dark" ? "Modo claro" : "Modo oscuro"}>
          <IconButton
            onClick={onToggleMode}
            aria-label={mode === "dark" ? "Activar modo claro" : "Activar modo oscuro"}
            sx={{
              position: "fixed",
              top: 16,
              right: 16,
              zIndex: (theme) => theme.zIndex.appBar,
              bgcolor: "background.paper",
              boxShadow: 1,
              "&:hover": { bgcolor: "background.paper" },
            }}
          >
            {mode === "dark" ? <LightModeOutlined /> : <DarkModeOutlined />}
          </IconButton>
        </Tooltip>
      )}
      <Stack spacing={3} sx={{ alignItems: "center", width: "100%", maxWidth: 460 }}>
        <Stack spacing={1.5} sx={{ alignItems: "center", textAlign: "center" }}>
          <Box
            sx={{
              width: 64,
              height: 64,
              borderRadius: "14px",
              bgcolor: "primary.main",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 8px 22px rgba(10,61,98,0.25)",
            }}
          >
            <Avatar
              sx={{ bgcolor: "transparent", color: "primary.contrastText", width: 34, height: 34 }}
            >
              <SchoolIcon />
            </Avatar>
          </Box>
          <Typography
            variant="h4"
            sx={{ color: "primary.main", fontSize: { xs: "1.75rem", sm: "2.125rem" } }}
          >
            UnrafTickets
          </Typography>
          <Typography
            sx={{
              color: "text.secondary",
              fontSize: { xs: 11, sm: 12 },
              letterSpacing: { xs: 1.2, sm: 2 },
              fontWeight: 600,
              textAlign: "center",
            }}
          >
            SOPORTE TÉCNICO INSTITUCIONAL
          </Typography>
        </Stack>

        <Card
          sx={{ width: "100%", p: { xs: 2, sm: 3 }, boxShadow: "0 10px 40px rgba(0,0,0,0.06)" }}
        >
          <Stack direction="row" spacing={{ xs: 1, sm: 1.5 }} sx={{ mb: 2 }}>
            <Button
              fullWidth
              variant={tab === 0 ? "contained" : "outlined"}
              onClick={() => handleTabChange(0)}
              sx={{ px: { xs: 1, sm: 2 }, fontSize: { xs: 12, sm: 14 } }}
            >
              INICIAR SESIÓN
            </Button>
            <Button
              fullWidth
              variant={tab === 1 ? "contained" : "outlined"}
              onClick={() => handleTabChange(1)}
              sx={{ px: { xs: 1, sm: 2 }, fontSize: { xs: 12, sm: 14 } }}
            >
              REGISTRARSE
            </Button>
          </Stack>

          <Box component="form" onSubmit={handleSubmit}>
            <Stack direction="row" spacing={{ xs: 1, sm: 1.5 }} sx={{ mb: 2 }}>
              <RoleCard
                active={role === "alumno"}
                onClick={() => handleRoleChange("alumno")}
                icon={<Person />}
                label="Alumno"
              />
              <RoleCard
                active={role === "staff"}
                onClick={() => handleRoleChange("staff")}
                icon={<SupportAgentOutlined />}
                label="Staff"
              />
              {tab === 0 && (
                <RoleCard
                  active={role === "admin"}
                  onClick={() => handleRoleChange("admin")}
                  icon={<AdminPanelSettings />}
                  label="Admin"
                />
              )}
            </Stack>

            {tab === 1 && (
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mb: 2 }}>
                <Box sx={{ flex: 1 }}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>Nombre</Typography>
                  <TextField
                    fullWidth
                    placeholder="Ej. Mateo"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    size="small"
                    sx={{ "& .MuiOutlinedInput-root": { bgcolor: "action.hover" } }}
                  />
                </Box>
                <Box sx={{ flex: 1 }}>
                  <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>Apellido</Typography>
                  <TextField
                    fullWidth
                    placeholder="Ej. Rossi"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    size="small"
                    sx={{ "& .MuiOutlinedInput-root": { bgcolor: "action.hover" } }}
                  />
                </Box>
              </Stack>
            )}

            {tab === 1 && role === "staff" && (
              <>
                <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>Área</Typography>
                <FormControl size="small" fullWidth sx={{ mb: 2 }}>
                  <Select
                    value={selectedArea}
                    onChange={(e) => setSelectedArea(e.target.value)}
                    sx={{ bgcolor: "action.hover" }}
                  >
                    <MenuItem value="" disabled>
                      Seleccione un área
                    </MenuItem>
                    {areas.map((a) => (
                      <MenuItem key={a.id} value={a.id}>
                        {a.nombre}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </>
            )}

            {tab === 1 && role === "staff" && (
              <>
                <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>
                  Código de Autorización
                </Typography>
                <TextField
                  fullWidth
                  type="password"
                  placeholder="Ingrese el código secreto"
                  value={authCode}
                  onChange={(e) => setAuthCode(e.target.value)}
                  size="small"
                  sx={{ mb: 2, "& .MuiOutlinedInput-root": { bgcolor: "action.hover" } }}
                />
              </>
            )}

            {tab === 0 && (role === "admin" || role === "staff") ? (
              <>
                <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>
                  Nombre de Usuario
                </Typography>
                <TextField
                  fullWidth
                  placeholder="Ej. Pedro Gonzalez"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  size="small"
                  sx={{ mb: 2, "& .MuiOutlinedInput-root": { bgcolor: "action.hover" } }}
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <Person sx={{ color: "text.secondary" }} />
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </>
            ) : (
              <>
                <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>Email</Typography>
                <TextField
                  key="student-email-input"
                  fullWidth
                  type="email"
                  placeholder="usuario@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  size="small"
                  sx={{ mb: 2, "& .MuiOutlinedInput-root": { bgcolor: "action.hover" } }}
                  slotProps={{
                    htmlInput: {
                      "aria-label": "Email",
                    },
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <MailOutlined sx={{ color: "text.secondary" }} />
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </>
            )}

            <Box sx={{ mb: tab === 1 ? 2 : 3 }}>
              <Stack
                direction="row"
                sx={{
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  flexWrap: "wrap",
                  gap: 0.5,
                  mb: 0.5,
                }}
              >
                <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Contraseña</Typography>
                {tab === 0 && (
                  <Link
                    href="#"
                    onClick={handleOpenModal}
                    sx={{
                      fontSize: 12,
                      color: "primary.main",
                      cursor: "pointer",
                      textDecoration: "none",
                      "&:hover": { textDecoration: "underline" },
                    }}
                  >
                    ¿Olvidó su contraseña?
                  </Link>
                )}
              </Stack>
              <TextField
                fullWidth
                type={show ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                size="small"
                sx={{ "& .MuiOutlinedInput-root": { bgcolor: "action.hover" } }}
                slotProps={{
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton size="small" onClick={() => setShow((s) => !s)}>
                          {show ? (
                            <VisibilityOff fontSize="small" />
                          ) : (
                            <VisibilityOutlined fontSize="small" />
                          )}
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </Box>

            {tab === 1 && (
              <>
                <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 0.5 }}>
                  Confirmar contraseña
                </Typography>
                <TextField
                  fullWidth
                  type={showConfirm ? "text" : "password"}
                  placeholder="••••••••"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  size="small"
                  sx={{ mb: 3, "& .MuiOutlinedInput-root": { bgcolor: "action.hover" } }}
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton size="small" onClick={() => setShowConfirm((s) => !s)}>
                            {showConfirm ? (
                              <VisibilityOff fontSize="small" />
                            ) : (
                              <VisibilityOutlined fontSize="small" />
                            )}
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </>
            )}

            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}
            {success && (
              <Alert severity="success" sx={{ mb: 2 }}>
                {success}
              </Alert>
            )}

            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={loading}
              sx={{
                py: 1.4,
                fontWeight: 700,
                fontSize: { xs: 13, sm: 14 },
                letterSpacing: { xs: 0.5, sm: 1 },
              }}
            >
              {tab === 1
                ? "CREAR CUENTA"
                : role === "admin"
                  ? "INGRESAR COMO ADMINISTRADOR"
                  : role === "staff"
                    ? "INGRESAR COMO STAFF"
                    : "INGRESAR COMO ALUMNO"}
            </Button>
          </Box>
        </Card>

        <Typography sx={{ fontSize: 13, color: "text.secondary", textAlign: "center" }}>
          ¿Necesita ayuda inmediata?{" "}
          <Link
            href="#"
            onClick={handleOpenContact}
            sx={{ fontWeight: 700, color: "primary.main" }}
          >
            Contactar Soporte
          </Link>
        </Typography>
      </Stack>

      {/* NUEVO COMPONENTE: Cartel flotante (Dialog) para el flujo de Olvidó su Contraseña */}
      <Dialog open={openModal} onClose={handleCloseModal} fullWidth maxWidth="xs">
        {!isSent ? (
          <Box component="form" onSubmit={handleSendRecovery}>
            <DialogTitle sx={{ fontWeight: 700, color: "primary.main" }}>
              Recuperar Contraseña
            </DialogTitle>
            <DialogContent>
              <DialogContentText sx={{ mb: 2, fontSize: 14, color: "text.secondary" }}>
                Ingresá tu correo electrónico y te enviaremos un código de seguridad para
                restablecer tu contraseña.
              </DialogContentText>
              {recoveryError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {recoveryError}
                </Alert>
              )}
              <TextField
                autoFocus
                required
                fullWidth
                type="email"
                label="Correo Electrónico"
                placeholder="tu_usuario@gmail.com"
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                variant="outlined"
                size="small"
                disabled={recoveryLoading}
              />
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button
                onClick={handleCloseModal}
                color="inherit"
                sx={{ fontWeight: 600 }}
                disabled={recoveryLoading}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="contained"
                color="primary"
                sx={{ fontWeight: 600 }}
                disabled={recoveryLoading}
              >
                {recoveryLoading ? "Enviando..." : "Enviar Código"}
              </Button>
            </DialogActions>
          </Box>
        ) : !isSuccess ? (
          <Box component="form" onSubmit={handleVerifyCode}>
            <DialogTitle sx={{ fontWeight: 700, color: "primary.main" }}>
              Restablecer Contraseña
            </DialogTitle>
            <DialogContent>
              <DialogContentText sx={{ mb: 2, fontSize: 14, color: "text.secondary" }}>
                Si <strong>{recoveryEmail}</strong> está registrado, te enviamos un código de
                recuperación (vence en 30 minutos). Copialo abajo junto con tu nueva contraseña.
              </DialogContentText>
              {recoveryError && (
                <Alert severity="error" sx={{ mb: 2 }}>
                  {recoveryError}
                </Alert>
              )}
              <Stack spacing={2}>
                <TextField
                  required
                  fullWidth
                  label="Código recibido en el mail"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  variant="outlined"
                  size="small"
                  disabled={recoveryLoading}
                />
                <TextField
                  required
                  fullWidth
                  type="password"
                  label="Nueva Contraseña"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  variant="outlined"
                  size="small"
                  disabled={recoveryLoading}
                />
                <TextField
                  required
                  fullWidth
                  type="password"
                  label="Confirmar Nueva Contraseña"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  variant="outlined"
                  size="small"
                  disabled={recoveryLoading}
                />
              </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.5 }}>
              <Button
                onClick={handleCloseModal}
                color="inherit"
                sx={{ fontWeight: 600 }}
                disabled={recoveryLoading}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="contained"
                color="primary"
                sx={{ fontWeight: 600 }}
                disabled={recoveryLoading}
              >
                {recoveryLoading ? "Verificando..." : "Cambiar Contraseña"}
              </Button>
            </DialogActions>
          </Box>
        ) : (
          <Box sx={{ p: 2, textAlign: "center" }}>
            <DialogTitle sx={{ color: "success.main", fontWeight: 700, fontSize: 22 }}>
              ¡Contraseña Actualizada!
            </DialogTitle>
            <DialogContent>
              <DialogContentText sx={{ fontSize: 14, color: "text.primary" }}>
                Tu contraseña fue cambiada exitosamente. Ya podés iniciar sesión con tu nueva
                contraseña.
              </DialogContentText>
            </DialogContent>
            <DialogActions sx={{ justifyContent: "center", pb: 1.5 }}>
              <Button
                onClick={handleCloseModal}
                variant="contained"
                color="success"
                sx={{ fontWeight: 600, px: 4 }}
              >
                Entendido
              </Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>

      {/* NUEVO COMPONENTE: Cartel flotante (Dialog) para Contactar Soporte */}
      <Dialog open={contactOpen} onClose={handleCloseContact} fullWidth maxWidth="sm">
        <DialogTitle
          sx={{
            fontWeight: 700,
            color: "primary.main",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          Contacto de Soporte
          <IconButton onClick={handleCloseContact} size="small">
            <Close />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ fontSize: 15, color: "text.primary" }}>
            Correo: soporte@unraf.edu.ar Personalmente: Campus UNRaf en Av Angela de la Casa 2500 -
            Rafaela Horarios de atención: 15 a 21hs
          </Typography>
        </DialogContent>
      </Dialog>
    </Box>
  );
}

function SchoolIcon() {
  return <SchoolOutlined sx={{ color: "inherit", fontSize: 34 }} />;
}
