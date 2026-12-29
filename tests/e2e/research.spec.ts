import { test, expect } from "@playwright/test";
test("federated search and editorial research path", async ({ page, request }) => {
  await page.goto("/");
  const path = page.getByRole("link", { name: "Как меняются мысли и сердце →", exact: true });
  await expect(path).toHaveAttribute("href", "/path/transform-thinking");
  await path.click();
  await expect(page.getByRole("heading", { name: "Преобразование мышления и сердца" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Рим 12:2", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Ин 8:32", exact: true }).click();
  await expect(page.getByRole("link", { name: /Азбука веры · John.8.32/ })).toHaveAttribute("href", "https://azbyka.ru/biblia/in/?Jn.8:32=");
  await expect(page.getByText("Тексты не загружены и не проверены редакцией Симфонии.", { exact: false })).toBeVisible();
  await page.goto("/search?q=" + encodeURIComponent("Ин 3:16"));
  await expect(page.getByRole("link", { name: "Евангелие от Иоанна 3:16", exact: true })).toBeVisible();
  const response = await request.post("/api/research", { headers: { origin: "http://127.0.0.1:34391" }, data: { query: "Ин 3:16" } });
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const pack = await response.json();
  expect(pack.evidence.some((e: {osis?: string}) => e.osis === "John.3.16")).toBe(true);
  expect(pack.externalLinks[0].mode).toBe("LINK_ONLY");
  expect(pack.answerStatus).toBe("NOT_GENERATED");
  const denied = await request.post("/api/research", { headers: { origin: "https://example.invalid" }, data: { query: "Ин 3:16" } });
  expect(denied.status()).toBe(403);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
