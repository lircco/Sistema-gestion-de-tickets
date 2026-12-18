import { test, expect } from "@playwright/test";
import { crearTicket, loginAlumno } from "./helpers";

// PNG válido de 1x1 píxel
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);
const PDF_MINIMO = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

test.describe("Adjuntos", () => {
  test("el alumno sube múltiples adjuntos y los abre por el endpoint autenticado", async ({
    page,
  }) => {
    await loginAlumno(page);
    await crearTicket(page, "Ticket E2E con múltiples adjuntos", [
      {
        name: "captura.png",
        mimeType: "image/png",
        buffer: PNG_1X1,
      },
      {
        name: "constancia.pdf",
        mimeType: "application/pdf",
        buffer: PDF_MINIMO,
      },
    ]);

    await page.getByText("Mis Tickets", { exact: true }).first().click();
    const fila = page.locator("tr", { hasText: "Ticket E2E con múltiples adjuntos" }).first();
    await expect(fila).toBeVisible();
    await expect(fila.getByText("captura.png")).toBeVisible();
    await expect(fila.getByText("constancia.pdf")).toBeVisible();

    const [respuestaPng, pestanaPng] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/adjuntos/")),
      page.waitForEvent("popup"),
      fila.getByText("captura.png").click(),
    ]);
    expect(respuestaPng.status()).toBe(200);
    expect(respuestaPng.headers()["content-type"]).toContain("image/png");
    expect(respuestaPng.headers()["x-content-type-options"]).toBe("nosniff");
    await pestanaPng.waitForURL(/^blob:/);
    await pestanaPng.close();

    const [respuestaPdf, pestanaPdf] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/adjuntos/")),
      page.waitForEvent("popup"),
      fila.getByText("constancia.pdf").click(),
    ]);
    expect(respuestaPdf.status()).toBe(200);
    expect(respuestaPdf.headers()["content-type"]).toContain("application/pdf");
    expect(respuestaPdf.headers()["x-content-type-options"]).toBe("nosniff");
    if (!pestanaPdf.isClosed()) {
      await pestanaPdf.close();
    }
  });

  test("el backend rechaza tipos de archivo no permitidos incluido SVG", async ({ page }) => {
    await loginAlumno(page);
    const api = "http://localhost:8000/api";
    // page.request comparte automáticamente las cookies HttpOnly de la sesión del navegador.
    const [area] = await (await page.request.get(`${api}/areas/`)).json();
    const [categoria] = await (await page.request.get(`${api}/categorias/`)).json();
    const cookies = await page.context().cookies();
    const csrfCookie = cookies.find((c) => c.name === "csrftoken");
    const headers = csrfCookie ? { "X-CSRFToken": csrfCookie.value } : {};

    for (const archivo of [
      { name: "script.html", mimeType: "text/html", buffer: Buffer.from("<script></script>") },
      {
        name: "xss.svg",
        mimeType: "image/svg+xml",
        buffer: Buffer.from("<svg onload=alert(1)></svg>"),
      },
    ]) {
      const respuesta = await page.request.post(`${api}/tickets/`, {
        headers,
        multipart: {
          titulo: "Adjunto no permitido",
          descripcion: "d",
          area_responsable: String(area.id),
          categoria: String(categoria.id),
          adjuntos: archivo,
        },
      });
      expect(respuesta.status()).toBe(400);
      expect(await respuesta.json()).toHaveProperty("adjuntos");
    }
  });
});
