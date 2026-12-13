import { expect, test } from "@playwright/test";

test("keeps the portfolio structurally light", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.waitForTimeout(350);

  const metrics = await page.evaluate(() => ({
    runningAnimations: document
      .getAnimations({ subtree: true })
      .filter((animation) => animation.playState === "running").length,
    canvasCount: document.querySelectorAll("canvas").length,
    svgCount: document.querySelectorAll("svg").length,
    interactiveInputs: document.querySelectorAll("input, textarea").length,
  }));

  expect(metrics.runningAnimations).toBeLessThanOrEqual(1);
  expect(metrics.canvasCount).toBe(1);
  expect(metrics.svgCount).toBeLessThan(12);
  expect(metrics.interactiveInputs).toBe(0);
});

test("keeps cumulative layout shift below 0.05", async ({ page }) => {
  await page.addInitScript(() => {
    (window as Window & { __cls?: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Array<
        PerformanceEntry & { hadRecentInput?: boolean; value?: number }
      >) {
        if (!entry.hadRecentInput) {
          (window as Window & { __cls?: number }).__cls! += entry.value ?? 0;
        }
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(600);
  expect(
    await page.evaluate(
      () => (window as Window & { __cls?: number }).__cls ?? 0,
    ),
  ).toBeLessThan(0.05);
});
