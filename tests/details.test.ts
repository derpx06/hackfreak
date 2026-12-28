/** Long descriptions come from platforms and often carry organisers' contacts: none may be kept. */
import { describe, expect, it } from "vitest";
import { aboutText, normalise } from "../src/pipeline/normalise.ts";
import { cities, NOW } from "./helpers.ts";

describe("aboutText", () => {
  it("turns HTML into plain paragraphs and lists", () => {
    const html = "<h2>About</h2><p>Build &amp; ship in <b>24 hours</b>.</p><ul><li>Teams of four</li><li>Free food</li></ul><script>alert(1)</script>";
    expect(aboutText(html)).toBe("About\nBuild & ship in 24 hours.\n\n• Teams of four\n\n• Free food");
  });

  it("turns Markdown into plain text and drops web addresses", () => {
    expect(aboutText("## Why\n\n**Build** with [our API](https://x.dev) ![logo](https://x.dev/a.png)\nSee https://x.dev/more\n- one\n- two")).toBe("Why\n\nBuild with our API\nSee\n• one\n• two");
  });

  it("drops every line with a phone number, an email or a chat link", () => {
    const text = [
      "A fine hackathon.",
      "Ravi: +91 98765 43210",
      "Meera (9876543210)",
      "Write to team&#64;college.edu",
      "mail us at team [at] college.edu",
      "Join https://chat.whatsapp.com/abc123",
      "WhatsApp group link below",
      "Ping us on t.me/hack",
      "Prizes worth ₹1,00,000 from 25/12/2026 to 27/12/2026.",
      "Student Coordinator: Asha Rao",
    ].join("\n");
    expect(aboutText(text)).toBe("A fine hackathon.\nPrizes worth ₹1,00,000 from 25/12/2026 to 27/12/2026.");
  });

  it("cuts a contact section off, names and all", () => {
    for (const heading of ["Contact Us", "<h3>Contact details:</h3>", "**For any queries, contact**", "📞 Coordinators", "Organising Committee"])
      expect(aboutText(`Real content.\n${heading}\nProf. A. Kumar\nAsha Rao`)).toBe("Real content.");
  });

  it("is nothing when nothing is left, and never longer than asked", () => {
    expect(aboutText("Call 98765 43210")).toBeNull();
    expect(aboutText(null)).toBeNull();
    expect(aboutText("word ".repeat(3000))!.length).toBeLessThanOrEqual(5001);
  });
});

it("cleans every detail a source hands over", () => {
  const l = normalise(
    { url: "https://a.org/1", title: "Hack", details: { about: "Hi\nasha@x.com", themes: ["AI", "", "call 9876543210"], eligibility: ["Students"], prizes: ["Winner: ₹5,000"], schedule: [{ name: "Round 1 9876543210", start: "2027-01-05T00:00:00.000Z", end: null }], participants: 12 } },
    "unstop", cities, NOW,
  );
  expect(l.details).toEqual({ about: "Hi", themes: ["AI", "call"], eligibility: ["Students"], prizes: ["Winner: ₹5,000"], schedule: [{ name: "Round", start: "2027-01-05T00:00:00.000Z", end: null }], participants: 12 });
  expect(normalise({ url: "https://a.org/2", title: "Hack" }, "unstop", cities, NOW).details).toBeNull();
});
