import { connect, expect, mod, test } from "./fixtures";
import type { Page } from "@playwright/test";


/** Escribe en el editor Monaco de la pestaña activa (sustituyendo lo que hubiera). */
async function setSql(page: Page, sql: string) {
  const editor = page.locator(".monaco-editor").first();
  await editor.click();
  await page.keyboard.press(`${mod}+a`);
  await page.keyboard.insertText(sql);
}
const run = (page: Page) => page.keyboard.press(`${mod}+Enter`);

test.describe("consultas y resultados", () => {
  test.beforeEach(async ({ app: page }) => {
    await connect(page);
    await page.keyboard.press(`${mod}+t`);
    await expect(page.locator(".monaco-editor").first()).toBeVisible();
  });

  test("ejecuta un SELECT y pinta las filas en el grid", async ({ app: page }) => {
    await setSql(page, "SELECT * FROM actor");
    await run(page);
    await expect(page.getByText("NOMBRE1", { exact: true })).toBeVisible();
    await expect(page.getByText("APELLIDO1", { exact: true })).toBeVisible();
    await expect(page.getByTestId("range")).toContainText("de 200");
  });

  test("⌘/Ctrl+K ⌘/Ctrl+C comenta, +U descomenta y ⌘/Ctrl+/ alterna (atajos de VS Code)", async ({ app: page }) => {
    await setSql(page, "SELECT 1");
    const text = () => page.locator(".monaco-editor .view-lines").first().innerText();
    const norm = async () => (await text()).replace(/\u00a0/g, " ").trim();
    await page.keyboard.press(`${mod}+k`);
    await page.keyboard.press(`${mod}+c`);
    await expect.poll(norm).toBe("-- SELECT 1");
    await page.keyboard.press(`${mod}+k`);
    await page.keyboard.press(`${mod}+u`);
    await expect.poll(norm).toBe("SELECT 1");
    await page.keyboard.press(`${mod}+/`);
    await expect.poll(norm).toBe("-- SELECT 1");
  });

  test("Cmd+Enter ejecuta la sentencia bajo el cursor o la selección; «Ejecutar todo» corre el script", async ({ app: page }) => {
    await setSql(page, "SELECT * FROM actor;\nSELECT * FROM film;");
    // El cursor queda al final: Cmd+Enter solo ejecuta la segunda sentencia.
    await run(page);
    await expect(page.getByText("PELÍCULA 1", { exact: true })).toBeVisible();
    await expect(page.getByText("NOMBRE1", { exact: true })).toHaveCount(0);

    // Selecciono la primera línea: Cmd+Enter ejecuta solo la selección.
    await expect(page.getByTestId("run-all")).toBeVisible(); // la ejecución anterior terminó
    await page.locator(".monaco-editor").first().click(); // el foco pudo pasar al grid de resultados
    await page.keyboard.press("ArrowUp"); // línea 1 (atajos de teclado independientes de la plataforma)
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Home");
    await page.keyboard.press("Shift+End");
    await page.keyboard.press("Shift+ArrowLeft"); // sin el «;» final
    await run(page);
    await expect(page.getByText("NOMBRE1", { exact: true })).toBeVisible();

    // El botón «Ejecutar todo» corre las dos sentencias (dos pestañas de resultado).
    await page.getByTestId("run-all").click();
    await expect(page.getByRole("tab", { name: /Resultado 2/ }).first()).toBeVisible();
  });

  test("un resultado enorme se trunca al tope y el grid sigue virtualizado", async ({ app: page }) => {
    await page.getByTestId("limit-select").selectOption("0"); // con el límite por defecto no se trunca
    await setSql(page, "SELECT * FROM big_numbers");
    await run(page);
    await expect(page.getByTestId("range")).toContainText(/100.000\+ filas \(truncado\)/);
    const rows = await page.getByTestId("result-grid").getByRole("row").count();
    expect(rows).toBeGreaterThan(0);
    expect(rows).toBeLessThan(100); // solo las filas visibles están en el DOM
  });

  test("cancelar una consulta larga devuelve el control", async ({ app: page }) => {
    await setSql(page, "SELECT SLEEP(60)");
    await run(page);
    const stop = page.getByRole("button", { name: /Cancelar|Detener/ }).first();
    await expect(stop).toBeVisible();
    await stop.click();
    await expect(page.getByText(/cancelad/i).first()).toBeVisible();
  });

  test("un error de sintaxis se muestra con su mensaje", async ({ app: page }) => {
    await setSql(page, "SELEC 1");
    await run(page);
    await expect(page.getByText(/Error de sintaxis/).first()).toBeVisible();
  });

  test("varias sentencias dan varios resultados y un exec informa filas afectadas", async ({ app: page }) => {
    await setSql(page, "SELECT * FROM actor; UPDATE actor SET first_name = 'X'");
    await page.getByTestId("run-all").click();
    await expect(page.getByText("NOMBRE1", { exact: true })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Resultado 2|Mensajes/ }).first()).toBeVisible();
  });

  test("el selector de base lista todas las bases sin haber abierto el panel de esquema", async ({ app: page }) => {
    const select = page.getByTestId("database-select");
    await expect(select.locator("option", { hasText: /^sakila$/ })).toHaveCount(1);
    await expect(select.locator("optgroup option", { hasText: "information_schema" })).toHaveCount(1);
    await expect(select.locator("optgroup option", { hasText: "mysql" })).toHaveCount(1);
    await select.selectOption("mysql");
    await expect(select).toHaveValue("mysql");
  });
});
