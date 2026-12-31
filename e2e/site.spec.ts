import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const titles = (page: Page) => page.locator(".ticket h3");

/** On a phone the filter panel is a sheet behind one button. */
async function openFilter(page: Page, name: string) {
  const all = page.getByRole("button", { name: /^Filters/ });
  if (await all.isVisible()) await all.click();
  const drop = page.locator(`[data-drop="${name}"]`);
  // in the sheet one filter is open at a time: go back to the list first
  const back = page.locator(".filterbar.open [data-drop][open] > summary");
  if ((await back.count()) && (await drop.getAttribute("open")) === null) await back.click();
  if (!(await drop.isVisible())) await page.getByRole("button", { name: /^All filters/ }).click();
  if ((await drop.getAttribute("open")) === null) await drop.locator("summary").click();
  return drop;
}
async function closeFilters(page: Page) {
  const done = page.locator(".done");
  if (await done.isVisible()) await done.click();
  else await page.keyboard.press("Escape");
}

/** Fails on anything the page itself logs as an error. */
test.beforeEach(({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
});

test("search as you type, open an event and find the outside register link", async ({ page }) => {
  await page.goto("/");
  await noSideScroll(page);
  await page.getByRole("searchbox", { name: "Search by name, city or organiser" }).fill("orbit");
  await expect(titles(page)).toHaveText(["Code Orbit Online"]);
  await expect(page).toHaveURL(/\?q=orbit$/);

  await page.getByRole("link", { name: "Code Orbit Online" }).click();
  await noSideScroll(page);
  const register = page.getByRole("link", { name: "Register on Devfolio" });
  await expect(register).toHaveAttribute("href", "https://organiser.example.org/event/1");
  await expect(register).toHaveAttribute("target", "_blank");
  await expect(register).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.getByText("IST").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "The run sheet" })).toBeVisible();
  await expect(page.getByText("Two days of orbit maths.")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("98765");
});

test("picks several filters at once without the dropdown closing", async ({ page }) => {
  await page.goto("/");
  const city = await openFilter(page, "city");
  await city.getByRole("checkbox", { name: /Delhi/ }).check();
  await expect(titles(page)).toHaveText(["Delhi Buildathon"]);
  await expect(city).toHaveAttribute("open", "");
  await city.getByRole("checkbox", { name: /Mumbai/ }).check();
  await expect(titles(page)).toHaveText(["Delhi Buildathon", "Mumbai AI Sprint"]);
  await expect(city.locator(".badge")).toHaveText("2");
  await noSideScroll(page);

  await closeFilters(page);
  const entry = await openFilter(page, "entry");
  await entry.getByRole("radio", { name: "Paid", exact: true }).check();
  await expect(titles(page)).toHaveText(["Mumbai AI Sprint"]);
  await expect(page).toHaveURL(/city=Delhi&city=Mumbai&fee=paid$/);

  await closeFilters(page);
  await page.getByRole("link", { name: "Clear all filters" }).click();
  await expect(titles(page)).toHaveCount(24);
});

test("quick picks switch on and off, and themes and team size narrow the list", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Solo friendly" }).click();
  await expect(titles(page)).toHaveText(["Poster Jam"]);
  await page.getByRole("link", { name: "Solo friendly" }).click();
  await expect(page).toHaveURL(/\/$/);
  const theme = await openFilter(page, "topic");
  await theme.getByRole("checkbox", { name: /AI and ML/ }).check();
  await expect(titles(page)).toHaveText(["Mumbai AI Sprint"]);
});

test("finds hackathons near me, and says what to do when location is refused", async ({ browser }) => {
  const allowed = await browser.newContext({ geolocation: { latitude: 18.52, longitude: 73.86 }, permissions: ["geolocation"] });
  const page = await allowed.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(page).toHaveURL(/near=18\.52%2C73\.86/);
  await expect(page.locator("#results .count")).toContainText("hackathons within 100 km");
  await expect(page.getByRole("link", { name: "Delhi Buildathon" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Code Orbit Online" })).toHaveCount(0);
  await expect(page.locator(".ticket .where b").first()).toHaveText("under 1 km");
  const distance = await openFilter(page, "distance");
  await distance.getByLabel("Measure from").selectOption("Mumbai");
  await expect(titles(page)).toHaveText(["Mumbai AI Sprint"]);
  await allowed.close();

  const refused = await (await browser.newContext({ permissions: [] })).newPage();
  await refused.goto("/");
  await refused.getByRole("button", { name: "Near me" }).click();
  await expect(refused.locator("#near-note")).toContainText("Pick a city");
});

test("saves an event in this browser and adds it to a calendar", async ({ page, request }) => {
  await page.goto("/?q=orbit");
  const save = page.getByRole("button", { name: "Save Code Orbit Online" });
  await save.click();
  await expect(save).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("button", { name: "Save Code Orbit Online" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: /^Saved/ }).click();
  await expect(titles(page)).toHaveText(["Code Orbit Online"]);

  await page.getByRole("link", { name: "Code Orbit Online" }).click();
  const link = page.getByRole("link", { name: "Add to calendar" });
  const file = await (await request.get((await link.getAttribute("href"))!)).text();
  expect(file).toContain("BEGIN:VEVENT");
  expect(file).toContain("SUMMARY:Register: Code Orbit Online");

  await page.getByRole("button", { name: "Save", exact: true }).click(); // press again to remove
  await page.getByRole("link", { name: /^Saved/ }).click();
  await expect(page.getByRole("heading", { name: "Nothing saved yet" })).toBeVisible();
  // one that has closed leaves the number too, so the menu never promises more than the page shows
  await page.evaluate(() => localStorage.setItem("hackzy:saved", '["closed-long-ago"]'));
  await page.goto("/?saved=closed-long-ago");
  await expect(page.locator("[data-saved-count]").first()).toHaveText("");
  expect(await page.evaluate(() => localStorage.getItem("hackzy:saved"))).toBe("[]");
});

test("shows India and online by default, everything with Worldwide", async ({ page }) => {
  await page.goto("/?q=toronto");
  await expect(page.getByRole("heading", { name: "Nothing matches" })).toBeVisible();
  if (await page.getByRole("button", { name: /^Filters/ }).isVisible()) await page.getByRole("button", { name: /^Filters/ }).click();
  else await page.getByRole("button", { name: /^All filters/ }).click();
  await page.getByRole("checkbox", { name: "Worldwide" }).check();
  await expect(titles(page)).toHaveText(["Toronto Hack Night"]);
});

test("loads the rest of a long list on scroll", async ({ page }) => {
  await page.goto("/");
  await expect(titles(page)).toHaveCount(24);
  await expect(page.locator(".end")).toBeHidden();
  await page.getByRole("link", { name: "Show more" }).scrollIntoViewIfNeeded();
  await expect(titles(page)).toHaveCount(40);
  await expect(page.locator(".end")).toBeVisible();
  const names = await titles(page).allTextContents();
  expect(new Set(names).size).toBe(40);
  const headings = await page.locator("#results .when-head").allTextContents();
  expect(new Set(headings).size).toBe(headings.length);
  await expect(page.getByRole("link", { name: "Show more" })).toHaveCount(0);

  // coming back from an event keeps everything that had loaded, and the place in it
  const last = page.locator(".ticket h3 a").last();
  await last.scrollIntoViewIfNeeded();
  const depth = await page.evaluate(() => scrollY);
  await last.click();
  await expect(page).toHaveURL(/\/event\//);
  await page.goBack();
  await expect(titles(page)).toHaveCount(40);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(depth - 200);

  // still works after the filters redraw the list
  await page.goto("/?q=orbit");
  await page.getByRole("searchbox").fill("");
  await expect(titles(page)).toHaveCount(24);
  await page.getByRole("link", { name: "Show more" }).scrollIntoViewIfNeeded();
  await expect(titles(page)).toHaveCount(40);
});

test("pages with links without JavaScript", async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto("/");
  await page.getByRole("link", { name: "Next" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(titles(page)).toHaveCount(16);
});

test("works from the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("/");
  await expect(page.getByRole("searchbox", { name: "Search by name, city or organiser" })).toBeFocused();
  const button = page.getByRole("button", { name: /^Filters/ });
  if (!(await button.isVisible())) return; // on a wide screen the panel is simply there
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await button.press("Enter");
  await expect(page.getByRole("button", { name: "Close filters" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("checkbox", { name: "Worldwide" })).toBeHidden();
  await expect(button).toBeFocused();
});

test("still filters without JavaScript", async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto("/");
  await page.getByRole("checkbox", { name: /^Online/ }).check();
  await page.locator('[data-drop="mode"]').getByRole("button", { name: "Show results" }).click();
  await expect(titles(page)).toHaveText(["Code Orbit Online"]);
});

test("keeps outside text as text and survives a missing poster", async ({ page }) => {
  let alerted = false;
  page.on("dialog", (d) => ((alerted = true), d.dismiss()));
  await page.goto("/?q=pwnathon");
  await expect(page.locator("h3 img")).toHaveCount(0);
  // while a poster is slow, the designed card stays visible underneath it
  await page.route("**/missing.png", () => {});
  await page.goto("/?city=Delhi", { waitUntil: "domcontentloaded" });
  await expect(page.locator(".poster img.front")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.unroute("**/missing.png");
  await page.goto("/?city=Delhi");
  await expect(page.locator(".poster img")).toHaveCount(0);
  await expect(page.locator(".poster span")).toHaveText("DB");
  expect(alerted).toBe(false);
});

test("marks a poster that loads", async ({ page }) => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.route("**/ok.png", (route) => route.fulfill({ contentType: "image/png", body: png }));
  await page.goto("/?q=poster+jam");
  await expect(page.locator(".poster img.front")).toHaveClass(/\bok\b/);
});

test("handles unknown addresses and serves health, sitemap and safety headers", async ({ page, request }) => {
  expect((await page.goto("/event/nope"))!.status()).toBe(404);
  expect((await page.goto("/nothing/here"))!.status()).toBe(404);
  expect((await request.get("/event/nope.ics")).status()).toBe(404);
  expect((await page.goto("/?page=999&team=zzz&within=-1&near=999,999&saved=a,b"))!.status()).toBe(200);
  // the health page is for whoever runs the site: nobody gets it without the password, and nothing links to it
  expect((await request.get("/status")).status()).toBe(401);
  expect((await request.get("/status", { headers: { authorization: `Basic ${btoa("admin:wrong")}` } })).status()).toBe(401);
  await page.goto("/");
  await expect(page.locator('a[href="/status"]')).toHaveCount(0);
  await page.setExtraHTTPHeaders({ authorization: `Basic ${btoa("admin:e2e-status")}` });
  await page.goto("/status");
  await expect(page.getByRole("cell", { name: "Devfolio" })).toBeVisible();
  await page.setExtraHTTPHeaders({});
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/event/code-orbit-online-");
  const health = await request.get("/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ ok: true, updatedAt: expect.any(String), events: 41 });
  const headers = (await request.get("/")).headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["permissions-policy"]).toContain("geolocation=(self)");
});

for (const scheme of ["light", "dark"] as const)
  test(`has no accessibility violations (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" }); // audit what has settled, not a drawer half way in
    await page.setExtraHTTPHeaders({ authorization: `Basic ${btoa("admin:e2e-status")}` });
    for (const path of ["/", "/?q=orbit", "/?q=nothingatall", "/status", "/event/nope", "/privacy", "/terms"]) {
      await page.goto(path);
      if (path === "/") {
        await noSideScroll(page);
        await openFilter(page, "when");
      }
      const found = (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${path}: ${v.id} ${v.nodes[0]?.target.join(" ")}`);
      expect(found).toEqual([]);
      await noSideScroll(page);
    }
    await page.goto("/?q=orbit");
    await page.getByRole("link", { name: "Code Orbit Online" }).click();
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `event: ${v.id} ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);
    await noSideScroll(page);
  });

test("finds me even if the list was redrawn while the browser was asking", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = (ok) => void setTimeout(() => ok({ coords: { latitude: 18.52, longitude: 73.86 } } as GeolocationPosition), 800);
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(page.locator(".loader")).toBeVisible();
  await page.getByRole("searchbox", { name: "Search by name, city or organiser" }).fill("sprint");
  await expect(page).toHaveURL(/q=sprint/);
  await expect(page).toHaveURL(/near=18\.52/);
  await expect(page.locator("#results .count")).toContainText("within 100 km");
});

test("the skip link jumps without reloading, and results are announced", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => ((window as any).marker = 1));
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  expect(await page.evaluate(() => (window as any).marker)).toBe(1);
  await page.getByRole("searchbox", { name: "Search by name, city or organiser" }).fill("orbit");
  await expect(page.locator("#announce")).toHaveText(/1 hackathon open/);
});

test("keeps the header on one line on the narrowest phones", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?q=orbit");
  await page.getByRole("button", { name: "Save Code Orbit Online" }).click();
  const brand = await page.getByRole("link", { name: "Hackzy" }).boundingBox();
  expect(brand!.height).toBeLessThan(50);
  await expect(page.locator(".brand .name")).toBeInViewport({ ratio: 1 });
  expect((await page.locator(".brand .name").boundingBox())!.width).toBeGreaterThan(45);
  expect(brand!.x + brand!.width).toBeLessThanOrEqual((await page.getByRole("navigation", { name: "Site", exact: true }).boundingBox())!.x);
  await noSideScroll(page);
});

test("shows a loader while the list or the next page is on its way", async ({ page }) => {
  await page.goto("/");
  const loader = page.locator(".loader");
  await expect(loader).toBeHidden();
  await page.route(/q=orbit/, async (route) => {
    await new Promise((done) => setTimeout(done, 1200));
    await route.continue();
  });
  await page.getByRole("searchbox").fill("orbit");
  await expect(loader).toContainText("Searching");
  await expect(loader.locator(".mark")).toBeVisible();
  await expect(titles(page)).toHaveText(["Code Orbit Online"]);
  await expect(loader).toBeHidden();

  // leaving covers the page; the click is stopped here, after the site has seen it, so that it can be looked at
  await page.evaluate(() => addEventListener("click", (e) => e.preventDefault()));
  await page.getByRole("link", { name: "Code Orbit Online" }).click();
  await expect(loader).toHaveAttribute("data-full", "");
  await expect(loader).toContainText("Loading the event");
});

test("every empty state says what to do next, and going offline is said out loud", async ({ page, context }) => {
  for (const [path, way] of [["/?q=nothingatall", "Clear all filters"], ["/?saved=", "Browse hackathons"], ["/nothing/here", "See open hackathons"], ["/event/nope", "See open hackathons"]] as const) {
    await page.goto(path);
    await expect(page.locator(".quiet .mark")).toBeVisible();
    await expect(page.locator(".quiet").getByRole("link", { name: way })).toBeVisible();
    await noSideScroll(page);
  }
  await page.goto("/");
  await expect(page.locator(".offline")).toBeHidden();
  await context.setOffline(true);
  await expect(page.locator(".offline")).toBeVisible();
  await context.setOffline(false);
  await expect(page.locator(".offline")).toBeHidden();
});

test("shows a grid, switches to a list and remembers it", async ({ page }) => {
  await page.goto("/");
  const columns = () => page.evaluate(() => new Set([...document.querySelectorAll(".ticket")].slice(0, 6).map((e) => Math.round(e.getBoundingClientRect().x))).size);
  const wide = (page.viewportSize()?.width ?? 0) > 700;
  await expect(page.getByRole("button", { name: "Grid" })).toHaveAttribute("aria-pressed", "true");
  expect(await columns()).toBeGreaterThan(wide ? 2 : 0);
  await page.getByRole("button", { name: "List" }).click();
  await expect(page.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(columns).toBe(1);
  await page.reload();
  await expect(page.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
  expect(await columns()).toBe(1);
  // the choice survives the filters redrawing the results
  await page.getByRole("searchbox").fill("sprint");
  await expect(page).toHaveURL(/q=sprint/);
  await expect(page.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
});

test("shows what closes soon one large at a time, with the rest queued", async ({ page }) => {
  await page.goto("/");
  const spot = page.getByRole("region", { name: "Closing soon" });
  const row = spot.locator(".reel");
  const at = () => row.evaluate((e) => Math.round(e.scrollLeft));
  const widths = await spot.locator(".reel li").evaluateAll((cards) => [...new Set(cards.map((c) => Math.round(c.getBoundingClientRect().width)))]);
  expect(widths).toHaveLength(1);
  const queue = spot.getByRole("list", { name: "Up next" });
  if (await queue.isVisible()) {
    const heights = await queue.locator("button").evaluateAll((all) => [...new Set(all.map((b) => Math.round(b.getBoundingClientRect().height)))]);
    expect(heights).toHaveLength(1);
    await queue.locator("button").nth(2).click();
    await expect(queue.locator("button").nth(2)).toHaveAttribute("aria-current", "true");
    await queue.locator("button").nth(0).click();
    await expect.poll(at).toBe(0);
  }
  // nothing lies over the row: the buttons sit above it
  const next = spot.getByRole("button", { name: "Next events" });
  expect((await next.boundingBox())!.y + (await next.boundingBox())!.height).toBeLessThanOrEqual((await row.boundingBox())!.y + 1);
  await next.click();
  await expect.poll(at).toBeGreaterThan(0);
  await spot.getByRole("button", { name: "Previous events" }).click();
  await expect.poll(at).toBe(0);
  // it moves on by itself once nobody is on it, unless stopped
  await spot.getByRole("button", { name: "Stop moving" }).click();
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.waitForTimeout(3900);
  expect(await at()).toBe(0);
  await spot.getByRole("button", { name: "Stop moving" }).click();
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await expect.poll(at, { timeout: 10_000 }).toBeGreaterThan(0);
  await noSideScroll(page);
  await page.getByRole("searchbox").fill("orbit");
  await expect(spot).toHaveCount(0);
  await page.getByRole("searchbox").fill("");
  await expect(spot).toBeVisible();
});

test("the crew answers a poke, and the foot ends on the name", async ({ page }) => {
  await page.goto("/");
  const pal = page.locator("h1 .crew .pal0");
  await pal.click({ force: true }); // they never stop breathing, so are never "stable"
  await expect(pal).toHaveClass(/\bjoy\b/);
  await pal.click({ force: true });
  await expect(pal).toHaveClass(/\bwow\b/);
  await expect(pal).not.toHaveClass(/\bwow\b/, { timeout: 4000 });
  // the name is the last thing on the page
  const letter = page.locator(".word i").first();
  const faint = await letter.evaluate((el) => getComputedStyle(el).color);
  const stood = (await page.locator(".word .crew").boundingBox())!.x;
  await letter.hover();
  await expect.poll(() => letter.evaluate((el) => getComputedStyle(el).color)).not.toBe(faint);
  await expect.poll(async () => (await page.locator(".word .crew").boundingBox())!.x).toBeLessThan(stood - 50);
  const gap = await page.evaluate(() => document.body.scrollHeight - (document.querySelector(".word")!.getBoundingClientRect().bottom + scrollY));
  expect(gap).toBeLessThanOrEqual(2);
});

test("looks further than 100 km when nothing is near, and offers cities when the browser will not say", async ({ browser }) => {
  // Goa: nothing within 100 km of it in the samples, but Pune is within 500
  const far = await browser.newContext({ geolocation: { latitude: 15.49, longitude: 73.83 }, permissions: ["geolocation"] });
  const page = await far.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "Near me" }).click();
  await expect(page.locator("#near-note")).toContainText("goes out to 500 km");
  await expect(page).toHaveURL(/within=500/);
  await expect(page.locator(".ticket").first()).toBeVisible();
  await far.close();

  const refused = await (await browser.newContext({ permissions: [] })).newPage();
  await refused.goto("/");
  await refused.getByRole("button", { name: "Near me" }).click();
  await refused.locator("#near-note").getByRole("button", { name: "Pune" }).click();
  await expect(refused).toHaveURL(/near=Pune/);
});

test("an event can be sent round, and one held in person shows where", async ({ page, context }) => {
  // only the map's address is checked: nothing here depends on reaching Google
  await page.goto("/?q=Delhi+Buildathon");
  await page.getByRole("link", { name: "Delhi Buildathon", exact: true }).click();
  const share = page.getByRole("region", { name: "Save and share" });
  await expect(share.getByRole("link", { name: "Share on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=Delhi%20Buildathon.*%2Fevent%2Fdelhi-buildathon/);
  for (const name of ["Share on WhatsApp", "Share on Telegram", "Share on LinkedIn", "Share on X"]) await expect(share.getByRole("link", { name })).toHaveAttribute("rel", "noopener noreferrer");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await share.getByRole("button", { name: "Copy link" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("/event/delhi-buildathon");
  await expect(page.locator(".venue iframe")).toHaveAttribute("src", /^https:\/\/www\.google\.com\/maps\?q=.*Delhi.*&output=embed$/);
  await expect(page.getByRole("link", { name: "Directions" })).toHaveAttribute("href", /maps\/dir\/\?api=1&destination=/);
  // the preview comes after the artwork and the share buttons, and on a phone after the whole event
  const top = async (selector: string) => (await page.locator(selector).first().boundingBox())!.y;
  expect(await top(".venue")).toBeGreaterThan(await top(".share"));
  // on a phone the name and the register button come before sharing, and the map after all of them
  if (page.viewportSize()!.width < 640) {
    expect(await top(".register-card")).toBeGreaterThan(await top("h1"));
    expect(await top(".share")).toBeGreaterThan(await top(".register-card"));
  }
  await noSideScroll(page);

  await page.goto("/?q=orbit");
  await page.getByRole("link", { name: "Code Orbit Online" }).click();
  await expect(page.getByRole("region", { name: "Save and share" })).toBeVisible();
  await expect(page.locator(".venue")).toHaveCount(0);
});

test("keeps one filter dropdown open at a time on a wide screen", async ({ page }) => {
  await page.goto("/");
  test.skip((page.viewportSize()?.width ?? 0) < 900, "narrow screens use a sheet");
  await expect(page.locator("[data-drop][open]")).toHaveCount(0);
  await openFilter(page, "city");
  await openFilter(page, "source");
  await expect(page.locator("[data-drop][open]")).toHaveCount(1);
  // it opens first and is moved back onto the page right after
  await expect.poll(() => page.locator('[data-drop="source"] .panel').evaluate((el) => el.getBoundingClientRect().right - innerWidth)).toBeLessThanOrEqual(0);
  await page.mouse.click(5, 500);
  await expect(page.locator("[data-drop][open]")).toHaveCount(0);
});

test("follows the system's theme until one is chosen, and remembers it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const button = page.getByRole("button", { name: "Dark theme" });
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await expect(button).toHaveAttribute("aria-pressed", "true");
  const dark = await background();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect.poll(background).not.toBe(dark);
  await page.reload();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  expect(await background()).not.toBe(dark);
  // choosing the system's own theme goes back to following it
  await button.click();
  await page.emulateMedia({ colorScheme: "light" });
  await expect(button).toHaveAttribute("aria-pressed", "false");
});

test("shows the first cards without scrolling, and keeps search in reach further down", async ({ page }) => {
  await page.goto("/");
  const height = page.viewportSize()!.height;
  expect((await page.locator("#results").boundingBox())!.y).toBeLessThan(height);
  const seek = page.getByRole("searchbox", { name: "Search hackathons" });
  await expect(seek).toHaveCount(0);
  await page.mouse.wheel(0, 1600);
  await expect(seek).toBeVisible();
  // the header and the filters are one sheet of glass, not two that blur differently
  await expect(page.locator("html")).toHaveClass(/\bjoined\b/);
  expect(await page.locator("header.bar").evaluate((e) => getComputedStyle(e).backdropFilter)).toBe("none");
  await seek.fill("orbit");
  await expect(titles(page)).toHaveText(["Code Orbit Online"]);
  await expect(page.locator("#q")).toHaveValue("orbit");
  await expect(page.locator(".card, .ticket").first()).toBeInViewport();
});

test("lists the filters in a sheet, gives each its own screen and clears them all", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^(All filters|Filters)/ }).click();
  const sheet = page.getByRole("dialog", { name: "Filters" });
  await expect(sheet.locator("[data-drop][open]")).toHaveCount(0);
  await expect(sheet.locator(".applied")).toBeHidden();
  const mode = sheet.locator('[data-drop="mode"]');
  await mode.locator("summary").click();
  await expect(sheet.locator('[data-drop="city"]')).toBeHidden();
  await mode.getByRole("checkbox", { name: /^Online/ }).check();
  await expect(sheet.getByRole("button", { name: "Show 1 hackathon" })).toBeVisible();
  await mode.locator("summary").click(); // back to the list
  await expect(sheet.locator('[data-drop="city"]')).toBeVisible();
  await expect(mode.locator(".said")).toHaveText("Online");
  await expect(sheet.getByRole("link", { name: "Remove Online" })).toBeVisible();
  expect((await new AxeBuilder({ page }).include(".side").analyze()).violations).toEqual([]);
  await sheet.getByRole("link", { name: "Clear all" }).click();
  await expect(sheet.locator(".applied")).toBeHidden();
  await expect(page).not.toHaveURL(/mode=/);
  await mode.locator("summary").click();
  await expect(mode.getByRole("checkbox", { name: /^Online/ })).not.toBeChecked();
  // the same chips stand above the list, and take themselves off there too
  await mode.getByRole("checkbox", { name: /^Online/ }).check();
  await page.getByRole("button", { name: "Close filters" }).click();
  await page.locator("#results").getByRole("link", { name: "Remove Online" }).click();
  await expect(page).not.toHaveURL(/mode=/);
  await expect(page.locator(".picked")).toHaveCount(0);
});
