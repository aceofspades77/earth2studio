import { expect, test } from "@playwright/test";

const SAMPLE = [
  "Inference GPU",
  "Result zip",
  "Object storage",
  "Geocatalog",
  "Finalize",
];

test.beforeEach(async ({ request, page }) => {
  const reset = await request.post("/v1/fleet/reset");
  expect(reset.ok()).toBeTruthy();
  await page.goto("/");
  await expect(page.getByRole("article", { name: "Inference GPU" })).toBeVisible();
});

test("shows GPU and CPU workers with heartbeat counts", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1, name: "Worker fleet" })).toBeVisible();
  await expect(page.getByText("5 workers")).toBeVisible();
  await expect(page.getByRole("group", { name: "Running" })).toContainText("2");
  await expect(page.getByRole("group", { name: "Idle" })).toContainText("1");
  await expect(page.getByRole("group", { name: "Paused" })).toContainText("1");
  await expect(page.getByRole("group", { name: "Error" })).toContainText("1");
  await expect(page.getByRole("group", { name: "Stale" })).toContainText("1");
  await expect(page.getByRole("article", { name: "Inference GPU" })).toContainText("GPU");
  await expect(page.getByRole("article", { name: "Geocatalog" }).getByText("Stale")).toBeVisible();
});

test("registers a worker and keeps it after reload", async ({ page }) => {
  await page.getByRole("button", { name: "Add worker" }).click();
  await page.getByRole("button", { name: "Create worker" }).click();
  await expect(page.getByRole("alert")).toHaveText("Name and role are required.");
  await expect(page.getByRole("dialog")).toBeVisible();

  await page.getByLabel("Name").fill("Tide watch");
  await page.getByLabel("Kind").selectOption("cpu");
  await page.getByLabel("Role").selectOption("result_zip");
  await page.getByLabel("Task").fill("Check Kahului gauge");
  await page.getByRole("button", { name: "Create worker" }).click();

  const created = page.getByRole("article", { name: "Tide watch" });
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("6 workers")).toBeVisible();
  await expect(created).toContainText("CPU");
  await expect(created).toContainText("Check Kahului gauge");
  await expect(created.getByText("Idle", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("article", { name: "Tide watch" })).toBeVisible();
});

test("starts, pauses, retries, pings, and assigns a job", async ({ page }) => {
  const zip = page.getByRole("article", { name: "Result zip" });
  await expect(zip.getByRole("button", { name: "Pause" })).toBeDisabled();
  await zip.getByRole("button", { name: "Start" }).click();
  await expect(zip.getByText("Running", { exact: true })).toBeVisible();

  const gpu = page.getByRole("article", { name: "Inference GPU" });
  await gpu.getByRole("button", { name: "Pause" }).click();
  await expect(gpu.getByText("Paused", { exact: true })).toBeVisible();

  const finalize = page.getByRole("article", { name: "Finalize" });
  await finalize.getByRole("button", { name: "Retry" }).click();
  await expect(finalize.getByText("Running", { exact: true })).toBeVisible();

  const catalog = page.getByRole("article", { name: "Geocatalog" });
  await expect(catalog.getByText("Stale", { exact: true })).toBeVisible();
  await catalog.getByRole("button", { name: "Ping" }).click();
  await expect(catalog.getByText("Running", { exact: true })).toBeVisible();

  const storage = page.getByRole("article", { name: "Object storage" });
  await storage.getByRole("button", { name: "Assign job" }).click();
  await storage.getByLabel("Task").fill("Replay January");
  await storage.getByRole("button", { name: "Save task" }).click();
  await expect(storage).toContainText("Replay January");
  await expect(storage).toContainText("Job job-");
});

test("filters and searches workers", async ({ page }) => {
  await page.getByRole("button", { name: "Running", exact: true }).click();
  await expect(page.getByRole("article", { name: "Inference GPU" })).toBeVisible();
  await expect(page.getByRole("article", { name: "Geocatalog" })).toBeVisible();
  await expect(page.getByRole("article", { name: "Result zip" })).toHaveCount(0);

  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByLabel("Search workers").fill("redis");
  await expect(page.getByRole("article", { name: "Finalize" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(1);
});

test("keeps an empty fleet after reload", async ({ page }) => {
  for (const name of SAMPLE) {
    await page.getByRole("article", { name }).getByRole("button", { name: "Remove" }).click();
  }
  await expect(page.getByText("0 workers")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("The fleet is empty.");
  await page.reload();
  await expect(page.getByText("0 workers")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
});

test("removes a worker and can restore the sample fleet", async ({ page }) => {
  await page
    .getByRole("article", { name: "Result zip" })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(page.getByRole("article", { name: "Result zip" })).toHaveCount(0);
  await expect(page.getByText("4 workers")).toBeVisible();

  await page.getByRole("button", { name: "Reset sample fleet" }).click();
  await expect(page.getByText("5 workers")).toBeVisible();
  await expect(page.getByRole("article", { name: "Result zip" })).toBeVisible();
});

test("stays usable on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: "Worker fleet", level: 1 })).toBeVisible();
  const add = page.getByRole("button", { name: "Add worker" });
  await expect(add).toBeVisible();
  const card = page.getByRole("article", { name: "Inference GPU" });
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  expect(box?.width ?? 0).toBeLessThanOrEqual(390);
  await add.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByLabel("Kind")).toBeVisible();
});
