import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";

const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

async function accessible(page: Page) {
  const found = (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${page.url()}: ${v.id} ${v.nodes[0]?.target.join(" ")}`);
  expect(found).toEqual([]);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 320, height: 640 });
  await noSideScroll(page);
  await page.setViewportSize(size);
}

/** A new browser, signed in through the fake Google, with the profile filled in. */
async function student(browser: Browser, who: string, javaScriptEnabled = true) {
  const { viewport, baseURL } = test.info().project.use;
  const context = await browser.newContext({ javaScriptEnabled, viewport: viewport!, baseURL: baseURL! });
  const page = await context.newPage();
  await page.goto("/?q=orbit");
  await page.getByRole("link", { name: "Sign in with Google", exact: true }).click();
  await page.getByLabel("Who").fill(who);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your profile" })).toBeVisible();
  await page.getByLabel("College").fill("PICT");
  await page.getByLabel("Skills, separated by commas").fill("React, ML");
  await page.getByLabel(/One contact link/).fill(`https://github.com/${who}`);
  await page.getByLabel("I am 18 or older").check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page).toHaveURL(/\/\?q=orbit$/); // back where they were before signing in
  await expect(page.getByRole("link", { name: "My teams" })).toBeVisible();
  return page;
}

const openEvent = async (page: Page) => {
  await page.goto("/?q=orbit");
  await page.getByRole("link", { name: "Code Orbit Online" }).click();
  await expect(page.getByRole("heading", { name: "Find a team" })).toBeVisible();
};

test("two students find each other: create, ask, accept, then contacts show", async ({ browser, page: stranger }, info) => {
  const [asha, ravi] = [`asha-${info.project.name}`, `ravi-${info.project.name}`];
  const idea = `A campus map for ${info.project.name}`;

  const owner = await student(browser, asha);
  await openEvent(owner);
  await owner.getByText("Start a team", { exact: true }).click();
  await owner.getByLabel("What you are building").fill(`${idea} <img src=x onerror=alert(1)> mail me at asha@example.com`);
  await owner.getByLabel("Skills wanted, separated by commas").fill("Design, Rust");
  await expect(owner.getByLabel("Spots open").locator("option")).toHaveCount(3); // teams of up to 4
  await owner.getByLabel("Spots open").selectOption("2");
  await accessible(owner);
  await owner.getByRole("button", { name: "Start the team" }).click();
  await expect(owner.getByRole("status")).toHaveText("Your team is up.");
  await expect(owner.locator("body")).not.toContainText("asha@example.com");
  await expect(owner.locator(".team img[src=x]")).toHaveCount(0);

  // someone who is not signed in sees the idea, but no names and no links
  await stranger.goto("/teams?skill=rust");
  const seen = stranger.locator(".team").filter({ hasText: idea });
  await expect(seen).toBeVisible();
  await expect(seen).not.toContainText(asha);
  expect(await stranger.content()).not.toContain(`github.com/${asha}`);
  await expect(seen.getByRole("link", { name: "Report this team" })).toHaveAttribute("href", /template=report\.yml/);
  await accessible(stranger);

  // the second student does it all without JavaScript
  const member = await student(browser, ravi, false);
  await member.goto("/teams");
  await member.getByLabel("Skill or idea").fill(idea);
  await member.getByRole("button", { name: "Show teams" }).click();
  const card = member.locator(".team");
  await expect(card).toHaveCount(1);
  await card.getByText("Ask to join", { exact: true }).click();
  await card.getByLabel(/A short note/).fill("I draw maps");
  await card.getByRole("button", { name: "Send request" }).click();
  await expect(member.getByRole("status")).toContainText("Request sent");
  await expect(card).toContainText("You have asked to join.");
  expect(await member.content()).not.toContain(`github.com/${asha}`);

  // asked is not yet yes: neither side sees the other's link
  await owner.goto("/my-teams");
  await expect(owner.getByText("I draw maps")).toBeVisible();
  expect(await owner.content()).not.toContain(`github.com/${ravi}`);
  await accessible(owner);
  await owner.getByRole("button", { name: `Accept ${ravi}` }).click();

  const link = (page: Page, who: string) => page.getByRole("link", { name: `Contact ${who} on github.com` });
  await expect(link(owner, ravi)).toHaveAttribute("href", `https://github.com/${ravi}`);
  await member.goto("/my-teams");
  await expect(link(member, asha)).toHaveAttribute("href", `https://github.com/${asha}`);
  await expect(member.locator(".team")).toContainText("1 spot open");
  await noSideScroll(member);
  await openEvent(member);
  await expect(member.getByText("Start a team", { exact: true })).toHaveCount(0);
  // axe needs JavaScript, so the same two pages are checked as the owner sees them
  await owner.goto("/my-teams");
  await accessible(owner);
  await openEvent(owner);
  await accessible(owner);

  await member.goto("/my-teams");
  await member.getByText("Leave team", { exact: true }).click();
  await member.getByRole("button", { name: "Yes, leave" }).click();
  await expect(member.getByRole("status")).toHaveText("You left the team.");
  expect(await member.content()).not.toContain(`github.com/${asha}`);

  // closing takes it off the list; deleting the account takes it away entirely
  await owner.goto("/my-teams");
  await owner.getByRole("button", { name: "Stop taking requests" }).click();
  await stranger.reload();
  await expect(seen).toHaveCount(0);
  await owner.getByRole("button", { name: "Take requests again" }).click();
  await owner.getByRole("link", { name: "Your profile" }).click();
  await accessible(owner);
  await owner.getByText("Delete my account").first().click();
  await owner.getByLabel("Yes, delete everything").check();
  await owner.getByRole("button", { name: "Delete my account" }).click();
  await expect(owner.getByRole("status")).toContainText("is deleted");
  await expect(owner.getByRole("link", { name: "Sign in with Google", exact: true })).toBeVisible();
  await stranger.reload();
  await expect(seen).toHaveCount(0);

  await owner.context().close();
  await member.context().close();
});

test("signing out ends the session, and only this site can post", async ({ browser, request }, info) => {
  const page = await student(browser, `meera-${info.project.name}`);
  const [cookie] = (await page.context().cookies()).filter((c) => c.name === "session");
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });

  const elsewhere: Record<string, string>[] = [{ origin: "https://evil.example" }, { "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site" }, {}];
  for (const headers of elsewhere) {
    const response = await request.post("/teams/act", { headers: { cookie: `session=${cookie!.value}`, ...headers }, form: { do: "create" } });
    expect(response.status()).toBe(403);
  }

  await page.goto("/profile");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in with Google", exact: true })).toBeVisible();
  // the old cookie is dead on the server, not only forgotten by the browser
  const after = await request.get("/my-teams", { headers: { cookie: `session=${cookie!.value}` }, maxRedirects: 0 });
  expect(after.status()).toBe(302);
  await page.context().close();
});

test("a sign-in that was not started here is refused", async ({ page }) => {
  await page.goto("/auth/callback?code=made-up&state=made-up");
  await expect(page.getByRole("status")).toContainText("Sign in did not finish");
});

test("without Google settings there is no sign-in and no teams", async ({ page }) => {
  await page.goto("http://127.0.0.1:4331/?q=orbit");
  await expect(page.getByRole("link", { name: /Sign in/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Sign in/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Teams" })).toHaveCount(0);
  await page.getByRole("link", { name: "Code Orbit Online" }).click();
  await expect(page.getByRole("heading", { name: "Find a team" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Find a team" })).toHaveCount(0);
  for (const path of ["/teams", "/my-teams", "/profile", "/auth/login", "/auth/callback"]) expect((await page.goto(`http://127.0.0.1:4331${path}`))!.status(), path).toBe(404);
});
