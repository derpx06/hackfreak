import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

export const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

export async function accessible(page: Page) {
  // things that slide or fade in are judged where they come to rest
  await page.emulateMedia({ reducedMotion: "reduce" });
  const found = (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${page.url()}: ${v.id} ${v.nodes[0]?.target.join(" ")}`);
  expect(found).toEqual([]);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 640 });
  await noSideScroll(page);
  // the header keeps to one line even on the narrowest phone
  expect((await page.locator("header.bar").boundingBox())!.height).toBeLessThan(80);
  await page.setViewportSize(size);
  await page.emulateMedia({ reducedMotion: null });
}

/** A new browser, signed in through a fake provider. New people land on their profile. */
export async function signedIn(browser: Browser, who: string, provider: "Google" | "GitHub" = "Google", javaScriptEnabled = true) {
  const { viewport, baseURL } = test.info().project.use;
  const context = await browser.newContext({ javaScriptEnabled, viewport: viewport!, baseURL: baseURL! });
  const page = await context.newPage();
  await page.goto("/?q=orbit");
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await page.getByRole("link", { name: `Sign in with ${provider}` }).click();
  await page.getByLabel("Who").fill(who);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  return page;
}
