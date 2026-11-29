import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("shows the sample fleet and status counts", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1, name: "Bot fleet" })).toBeVisible();
  await expect(page.getByText("4 bots")).toBeVisible();
  await expect(page.getByRole("group", { name: "Running" })).toContainText("1");
  await expect(page.getByRole("group", { name: "Idle" })).toContainText("1");
  await expect(page.getByRole("group", { name: "Paused" })).toContainText("1");
  await expect(page.getByRole("group", { name: "Error" })).toContainText("1");
  await expect(page.getByRole("article", { name: "FourCastNet" })).toBeVisible();
  await expect(page.getByRole("article", { name: "GFS Fetch" })).toBeVisible();
});

test("adds a bot and keeps it after reload", async ({ page }) => {
  await page.getByRole("button", { name: "Add bot" }).click();
  await page.getByRole("button", { name: "Create bot" }).click();
  await expect(page.getByRole("alert")).toHaveText("Name and role are required.");
  await expect(page.getByRole("dialog")).toBeVisible();

  await page.getByLabel("Name").fill("Tide watch");
  await page.getByLabel("Role").fill("Monitor");
  await page.getByLabel("Task").fill("Check Kahului gauge");
  await page.getByRole("button", { name: "Create bot" }).click();

  const created = page.getByRole("article", { name: "Tide watch" });
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("5 bots")).toBeVisible();
  await expect(created).toContainText("Monitor");
  await expect(created).toContainText("Check Kahului gauge");
  await expect(created.getByText("Idle", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("article", { name: "Tide watch" })).toBeVisible();
});

test("starts, pauses, retries, and assigns a task", async ({ page }) => {
  const gfs = page.getByRole("article", { name: "GFS Fetch" });
  await expect(gfs.getByRole("button", { name: "Pause" })).toBeDisabled();
  await gfs.getByRole("button", { name: "Start" }).click();
  await expect(gfs.getByText("Running", { exact: true })).toBeVisible();
  await gfs.getByRole("button", { name: "Pause" }).click();
  await expect(gfs.getByText("Paused", { exact: true })).toBeVisible();

  const serve = page.getByRole("article", { name: "Serve worker" });
  await serve.getByRole("button", { name: "Retry" }).click();
  await expect(serve.getByText("Running", { exact: true })).toBeVisible();

  const scorecard = page.getByRole("article", { name: "Scorecard" });
  await scorecard.getByRole("button", { name: "Assign task" }).click();
  await scorecard.getByLabel("Task").fill("Replay January");
  await scorecard.getByRole("button", { name: "Save task" }).click();
  await expect(scorecard).toContainText("Replay January");
});

test("filters and searches the fleet", async ({ page }) => {
  await page.getByRole("button", { name: "Running", exact: true }).click();
  await expect(page.getByRole("article", { name: "FourCastNet" })).toBeVisible();
  await expect(page.getByRole("article", { name: "GFS Fetch" })).toHaveCount(0);

  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByLabel("Search bots").fill("redis");
  await expect(page.getByRole("article", { name: "Serve worker" })).toBeVisible();
  await expect(page.getByRole("article", { name: "FourCastNet" })).toHaveCount(0);
  await expect(page.getByRole("article")).toHaveCount(1);
});

test("keeps an empty fleet after reload", async ({ page }) => {
  for (const name of ["FourCastNet", "GFS Fetch", "Scorecard", "Serve worker"]) {
    await page.getByRole("article", { name }).getByRole("button", { name: "Remove" }).click();
  }
  await expect(page.getByText("0 bots")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("The fleet is empty.");
  await page.reload();
  await expect(page.getByText("0 bots")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
});

test("removes a bot and can restore the sample fleet", async ({ page }) => {
  await page.getByRole("article", { name: "GFS Fetch" }).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("article", { name: "GFS Fetch" })).toHaveCount(0);
  await expect(page.getByText("3 bots")).toBeVisible();

  await page.getByRole("button", { name: "Reset sample fleet" }).click();
  await expect(page.getByText("4 bots")).toBeVisible();
  await expect(page.getByRole("article", { name: "GFS Fetch" })).toBeVisible();
});

test("stays usable on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: "Bot fleet", level: 1 })).toBeVisible();
  const add = page.getByRole("button", { name: "Add bot" });
  await expect(add).toBeVisible();
  const card = page.getByRole("article", { name: "FourCastNet" });
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  expect(box?.width ?? 0).toBeLessThanOrEqual(390);
  await add.click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
