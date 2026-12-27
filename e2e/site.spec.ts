import { expect, test } from "@playwright/test";

const noSideScroll = async (page: import("@playwright/test").Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("search, filter by online, open an event and find the outside register link", async ({ page }) => {
  await page.goto("/");
  await noSideScroll(page);
  await page.getByRole("searchbox").fill("orbit");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Code Orbit Online"]);

  await page.getByRole("searchbox").fill("");
  await page.getByLabel("Mode").selectOption("online");
  await expect(page).toHaveURL(/mode=online/);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Code Orbit Online"]);

  await page.getByRole("link", { name: "Code Orbit Online" }).click();
  await noSideScroll(page);
  const register = page.getByRole("link", { name: "Register on Devfolio" });
  await expect(register).toHaveAttribute("href", "https://organiser.example.org/event/1");
  await expect(register).toHaveAttribute("target", "_blank");
  await expect(register).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByText("IST").first()).toBeVisible();
});

test("shows India and online by default, everything with Worldwide", async ({ page }) => {
  await page.goto("/?q=toronto");
  await expect(page.getByRole("heading", { name: "Nothing matches" })).toBeVisible();
  await page.goto("/?q=toronto&world=1");
  await expect(page.getByRole("link", { name: "Toronto Hack Night" })).toBeVisible();
});

test("filters by city with its clean name, and pages the list", async ({ page }) => {
  await page.goto("/?city=Delhi");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Delhi Buildathon"]);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(30);
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/page=2/);
});

test("keeps outside text as text and survives a missing poster", async ({ page }) => {
  let alerted = false;
  page.on("dialog", (d) => ((alerted = true), d.dismiss()));
  await page.goto("/?q=pwnathon");
  await expect(page.locator("h2 img")).toHaveCount(0);
  // while a poster is slow, the designed card stays visible underneath it
  await page.route("**/missing.png", () => {});
  await page.goto("/?city=Delhi", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".poster img")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.unroute("**/missing.png");
  await page.goto("/?city=Delhi");
  await expect(page.locator(".poster img")).toHaveCount(0);
  await expect(page.locator(".poster span")).toHaveText("Delhi Buildathon");
  expect(alerted).toBe(false);
});

test("handles unknown events and lists health and sitemap", async ({ page, request }) => {
  expect((await page.goto("/event/nope"))!.status()).toBe(404);
  await page.goto("/status");
  await expect(page.getByRole("cell", { name: "Devfolio" })).toBeVisible();
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/event/code-orbit-online-");
});

test("marks a poster that loads", async ({ page }) => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.route("**/ok.png", (route) => route.fulfill({ contentType: "image/png", body: png }));
  await page.goto("/?q=poster+jam");
  await expect(page.locator(".poster img")).toHaveClass("ok");
});
