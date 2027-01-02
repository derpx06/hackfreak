import { expect, test, type Page } from "@playwright/test";
import { accessible, noSideScroll, signedIn } from "./helpers.ts";

const save = async (page: Page, college: string) => {
  await page.getByRole("switch", { name: "Let people find me" }).check();
  await page.getByLabel("College").fill(college);
  await page.getByLabel("I am 18 or older").check();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page).toHaveURL(/\/\?q=orbit$/);
};
/** The profile of one person, reached the way a student would: by college on the people page. */
const find = async (page: Page, college: string, who: string) => {
  await page.goto("/people");
  await page.getByLabel("Name, skill, college or city").fill(college);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("link", { name: who, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: who })).toBeVisible();
};

test("two students find each other, chat only after a yes, team up, and can block", async ({ browser }, info) => {
  test.slow(); // two browsers, many pages and an accessibility check on most of them
  const [dev, des] = [`dev-${info.project.name}`, `des-${info.project.name}`];
  const college = `COEP${info.project.name}`; // one word: the search also looks at names

  // one signs in with GitHub and their public work arrives with them
  const a = await signedIn(browser, dev, "GitHub");
  await expect(a.locator("body")).toContainText(`@${dev}`);
  await a.getByLabel("TypeScript").check();
  await a.getByLabel("Backend").check();
  await a.locator("summary", { hasText: "Links" }).click();
  await a.getByLabel("College").fill(college);
  await a.getByLabel("LinkedIn profile").fill("https://evil.example/in/me");
  await a.getByRole("switch").check();
  await a.getByLabel("I am 18 or older").check();
  await a.getByRole("button", { name: "Save profile" }).click();
  await expect(a.getByRole("alert")).toContainText("LinkedIn");
  await a.getByLabel("LinkedIn profile").fill(`linkedin.com/in/${dev}`);
  await accessible(a);
  await save(a, college);

  // the other signs in with Google, and does without JavaScript until the chat
  const b = await signedIn(browser, des, "Google", false);
  await b.getByLabel("Design").check();
  await b.getByLabel("Skills, separated by commas").fill("Figma");
  await save(b, college);

  await find(b, college, dev);
  await expect(b.locator(".repos li")).toHaveCount(2);
  await expect(b.getByRole("link", { name: "campus-map" })).toHaveAttribute("href", `https://github.com/${dev}/campus-map`);
  await expect(b.getByRole("link", { name: `linkedin.com/in/${dev}` })).toHaveAttribute("rel", /noopener/);
  expect(await b.content()).not.toContain(`${dev}@example.com`);
  await b.getByLabel(`Say hi to ${dev}`).fill("I design, you build? <img src=x onerror=alert(1)>");
  await b.getByRole("button", { name: "Send", exact: true }).click();
  await expect(b.getByRole("status")).toContainText("once they accept");
  await expect(b.getByRole("link", { name: `Message ${dev}` })).toHaveCount(0);

  await a.goto("/people");
  await a.getByLabel("Name, skill, college or city").fill(college);
  await a.getByRole("button", { name: "Search", exact: true }).click();
  await expect(a.locator(".who")).toContainText("Brings Design, which you don't do");
  await expect(a.locator(".who")).toContainText("Same college");
  await expect(a.getByRole("link", { name: `Answer: ${des}` })).toBeVisible(); // they said hi first
  await accessible(a);

  await a.getByRole("link", { name: "Messages" }).click();
  await expect(a.locator(".asks")).toContainText("I design, you build?");
  await expect(a.locator(".asks img[src=x]")).toHaveCount(0);
  await accessible(a);
  await a.getByRole("button", { name: `Accept ${des}` }).click();
  await expect(a).toHaveURL(/\/messages\/[^/]+#end$/);
  await expect(a.locator(".talk")).toContainText("Say hello");

  // a message arrives on the other side without a reload
  await a.getByRole("textbox", { name: `Message ${des}` }).fill("Yes. Saturday?");
  await a.getByRole("button", { name: "Send" }).click();
  await expect(a.locator(".thread li.mine")).toHaveText(/Yes\. Saturday\?/);
  await b.goto("/messages");
  await expect(b.locator(".chats")).toContainText("Yes. Saturday?");
  await b.getByRole("link", { name: dev }).first().click();
  await b.getByRole("textbox", { name: `Message ${dev}` }).fill("Saturday works <b>!");
  await b.getByRole("button", { name: "Send" }).click();
  await expect(b.locator(".thread li.mine p")).toHaveText("Saturday works <b>!");
  await expect(a.locator(".thread li.theirs p")).toHaveText("Saturday works <b>!", { timeout: 15_000 });
  await accessible(a);
  await noSideScroll(b);

  // a team, and an invite from the profile
  await a.goto("/?q=orbit");
  await a.getByRole("link", { name: "Code Orbit Online" }).click();
  await a.getByText("Start a team", { exact: true }).click();
  await a.getByLabel("What you are building").fill(`A transit helper for ${info.project.name}`);
  await a.getByRole("button", { name: "Start the team" }).click();
  await a.getByRole("button", { name: "I'm looking for a team here" }).click();
  await expect(a.getByRole("status")).toHaveText("You are now listed for this hackathon.");
  await accessible(a);
  await find(a, college, des);
  await a.getByText("Invite to your team", { exact: true }).click();
  await a.getByLabel("A short note (optional)").fill("Join us");
  await a.getByRole("button", { name: "Send invite" }).click();
  await expect(a.getByRole("status")).toHaveText("Invite sent.");
  await accessible(a);
  await b.goto("/messages");
  await b.getByRole("button", { name: "Join team" }).click();
  await expect(b.getByRole("status")).toContainText("You are on the team");
  await b.goto("/my-teams");
  await expect(b.locator(".team")).toContainText(`A transit helper for ${info.project.name}`);

  // blocking ends it for both, at once, even with the chat open
  await b.goto("/messages");
  await b.getByRole("link", { name: dev }).first().click();
  await b.getByText("Block or report", { exact: true }).click();
  await b.getByRole("button", { name: `Block ${dev}` }).click();
  await expect(b.getByRole("status")).toContainText("Blocked");
  await expect(a).toHaveURL(/\/people\//); // still on the profile they were on
  await a.reload();
  await expect(a.getByRole("heading", { name: "This profile is not available" })).toBeVisible();
  await a.goto("/messages");
  await expect(a.locator("body")).not.toContainText(des);
  await b.goto("/profile");
  await accessible(a);
  await expect(b.getByRole("button", { name: `Unblock ${dev}` })).toBeVisible();

  await a.context().close();
  await b.context().close();
});

test("GitHub can be connected to a Google account, and removed again", async ({ browser }, info) => {
  const who = `both-${info.project.name}`;
  const page = await signedIn(browser, who);
  await page.getByRole("link", { name: "Connect GitHub" }).click();
  await page.getByLabel("Who").fill(who);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("status")).toHaveText("Connected.");
  await expect(page.locator(".accounts")).toContainText(`@${who}`);

  // the same GitHub now opens the same account
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.goto("/signin?next=/profile");
  await accessible(page);
  await page.getByRole("link", { name: "Sign in with GitHub" }).click();
  await page.getByLabel("Who").fill(who);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.goto("/profile");
  await expect(page.locator(".accounts")).toContainText("Google");
  await expect(page.locator(".accounts")).toContainText("Connected.");
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("status")).toContainText("GitHub removed");
  await expect(page.locator(".accounts")).not.toContainText(`@${who}`);
  await page.context().close();
});
