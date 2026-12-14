import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 } });

async function expectNoHorizontalOverflow(page) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);
}

async function openMobileDrawerAndSelect(page, label) {
  await page.getByLabel("Abrir menú").click();
  const drawer = page.locator(".MuiDrawer-paper");
  await expect(drawer).toBeVisible();
  await drawer.getByText(label, { exact: true }).click();
}

test.describe("Diseño responsive mobile (375x812)", () => {
  test("Login y Registro no presentan desborde horizontal en mobile", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("UnrafTickets")).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "REGISTRARSE" }).click();
    await expect(page.getByPlaceholder("Ej. Mateo")).toBeVisible();
    await expectNoHorizontalOverflow(page);

    await page.getByRole("button", { name: "INICIAR SESIÓN" }).click();
    await page.getByText("¿Olvidó su contraseña?").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("Vistas de Alumno en mobile: tarjetas, buscador desplegable, KB y modales sin desborde", async ({
    page,
  }) => {
    await page.goto("/");
    const emailInput = page
      .getByPlaceholder("usuario@gmail.com")
      .or(page.getByRole("textbox", { name: /email/i }))
      .first();
    await emailInput.fill("alumno_e2e@test.com");
    await page.getByPlaceholder("••••••••").first().fill("password123");
    await page.locator('button[type="submit"]').click();

    await expect(page.getByText("Crear Nuevo Ticket")).toBeVisible();
    await expect(page.getByLabel("Abrir menú")).toBeVisible();
    await expect(page.getByText("UNRaf", { exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // Modal de Nuevo Ticket
    await page.getByText("Crear Nuevo Ticket").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.getByRole("button", { name: "Cancelar" }).click();

    // Mis Tickets + buscador desplegable
    await openMobileDrawerAndSelect(page, "Mis Tickets");
    await expect(page).toHaveURL(/\/tickets/);
    await expect(page.locator("table")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    await page.getByLabel("Buscar tickets").click();
    await expect(page.getByLabel("Buscar ticket por ID o asunto")).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.getByLabel("Cerrar búsqueda").click();

    // Base de Conocimiento y modal lector
    await openMobileDrawerAndSelect(page, "Base de Conocimiento");
    await expect(page).toHaveURL(/\/kb/);
    await expectNoHorizontalOverflow(page);

    await page.getByText("Acceso al SIU Guaraní").first().click();
    const readerDialog = page.getByRole("dialog");
    await expect(readerDialog).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.getByRole("button", { name: "Cerrar", exact: true }).click();

    // Configuración
    await openMobileDrawerAndSelect(page, "Configuración");
    await expect(page).toHaveURL(/\/settings/);
    await expectNoHorizontalOverflow(page);
  });

  test("Vistas de Staff/Admin en mobile: inicio, detalle, lista, áreas y reportes sin desborde", async ({
    page,
  }) => {
    await page.goto("/");
    const adminBtn = page
      .getByRole("button", { name: "Admin", exact: true })
      .or(page.getByTestId("role-admin"))
      .first();
    await adminBtn.click();
    await page.getByPlaceholder("Ej. Pedro Gonzalez").fill("admin_e2e");
    await page.getByPlaceholder("••••••••").first().fill("password123");
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByText("Tickets Recientes")).toBeVisible();
    await expect(page.locator("table")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    // Abrir ticket desde tarjeta mobile
    const ticketCard = page.locator('[data-testid^="ticket-mobile-card-"]', {
      hasText: "Ticket de Prueba Global",
    });
    await expect(ticketCard).toBeVisible();
    await ticketCard.click();
    await expect(page.getByText("Historial de Mensajes")).toBeVisible();
    await expectNoHorizontalOverflow(page);

    // Lista de Tickets
    await openMobileDrawerAndSelect(page, "Lista de Tickets");
    await expect(page).toHaveURL(/\/admin\/tickets/);
    await expect(page.locator("table")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    // Gestión de Áreas
    await openMobileDrawerAndSelect(page, "Gestión de Áreas");
    await expect(page).toHaveURL(/\/admin\/areas/);
    await expect(page.locator("table")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    // Reportes
    await openMobileDrawerAndSelect(page, "Reportes");
    await expect(page).toHaveURL(/\/admin\/reports/);
    await expectNoHorizontalOverflow(page);

    // Configuración
    await openMobileDrawerAndSelect(page, "Configuración");
    await expect(page).toHaveURL(/\/admin\/settings/);
    await expectNoHorizontalOverflow(page);
  });
});
