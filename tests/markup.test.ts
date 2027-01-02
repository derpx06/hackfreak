import { expect, it } from "vitest";
import { bare, bullets, carryOn, projectUrl, spans, wrap } from "../src/markup.ts";

it("cuts a text into looks and puts it together unchanged", () => {
  const text = "Use *bold* and _soft_, *_both_* or 5*3*2 and snake_case_name. See github.com/a/b_c. Not evil.example/x";
  const cut = spans(text);
  expect(cut.map((s) => s.text).join("")).toBe(text);
  const look = (t: string) => cut.find((s) => s.text === t);
  expect(look("bold")).toEqual({ text: "bold", bold: true });
  expect(look("soft")).toEqual({ text: "soft", italic: true });
  expect(look("both")).toEqual({ text: "both", bold: true, italic: true });
  expect(look("github.com/a/b_c")).toEqual({ text: "github.com/a/b_c", link: "https://github.com/a/b_c" });
  expect(cut.filter((s) => s.link)).toHaveLength(1);
  expect(bare(text)).toContain("Use bold and soft, both or 5*3*2 and snake_case_name.");
  expect(bare("two\n*lines*\n* not * this")).toBe("two\nlines\n* not * this");
});

it("lets links go only to places where projects live", () => {
  for (const bad of ["https://github.com.evil.example/a", "https://a:b@github.com/a", "javascript:alert(1)", "https://github.com", "https://evilgithub.com/a", "http://"]) expect(projectUrl(bad), bad).toBeNull();
  expect(projectUrl("https://bus-app.vercel.app")).toBe("https://bus-app.vercel.app/");
  expect(projectUrl("github.com/asha/bus?tab=x")).toBe("https://github.com/asha/bus");
  expect(projectUrl("youtube.com/watch?v=abc")).toBe("https://youtube.com/watch?v=abc");
});

it("makes what is selected bold, and plain again", () => {
  const on = wrap({ text: "a big day", start: 2, end: 6 }, "*"); // the space after it stays outside
  expect(on).toEqual({ text: "a *big* day", start: 3, end: 6 });
  expect(wrap(on, "*")).toEqual({ text: "a big day", start: 2, end: 5 });
  expect(wrap({ text: "", start: 0, end: 0 }, "_")).toEqual({ text: "__", start: 1, end: 1 });
  expect(wrap({ text: "*bus*", start: 4, end: 4 }, "*")).toEqual({ text: "*bus*", start: 5, end: 5 });
  expect(wrap({ text: "*bus *", start: 5, end: 5 }, "*")).toEqual({ text: "*bus* ", start: 6, end: 6 });
  expect(wrap({ text: "a *b*", start: 2, end: 2 }, "*").text).toBe("a ***b*"); // in front of bold words is not inside them
  expect(wrap({ text: "- one\n\n- two", start: 0, end: 12 }, "*").text).toBe("- *one*\n\n- *two*");
});

it("turns lines into a list, carries it on with Enter, and ends it on an empty point", () => {
  const list = bullets({ text: "x\none\ntwo", start: 3, end: 7 });
  expect(list).toEqual({ text: "x\n- one\n- two", start: 5, end: 11 });
  expect(bullets(list).text).toBe("x\none\ntwo");
  expect(carryOn("- one", "- one\n")).toEqual({ text: "- one\n- ", start: 8, end: 8 });
  expect(carryOn("- one\n- two", "- one\n\n- two")).toEqual({ text: "- one\n- \n- two", start: 8, end: 8 });
  expect(carryOn("- one\n- ", "- one\n- \n")).toEqual({ text: "- one\n", start: 6, end: 6 });
  expect(carryOn("one", "one\n")).toBeNull();
  expect(carryOn("- one", "- ones")).toBeNull();
});
