/**
 * The Google Play pictures in docs/play/, taken from the real app screens with made-up hackathons, posters and people.
 * Google may refuse other companies' logos and posters, so nothing here comes from a real listing.
 *   1. in app/:  EXPO_PUBLIC_SITE_URL=http://localhost:4325 npx expo export -p web
 *   2. serve that folder, sending unknown addresses to index.html
 *   3. APP_URL=http://localhost:8090 node tools/play-pictures.ts [phone|tablet|banner|icon]
 */
import { chromium, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const APP = process.env.APP_URL ?? "http://localhost:8090";
const ROOT = `${import.meta.dirname}/..`;
const OUT = `${ROOT}/docs/play`;
const now = new Date().setHours(17, 40, 0, 0); // the pages are told it is this late too
const day = (n: number, hour = 18) => new Date(Math.floor(now / 86_400_000 + n) * 86_400_000 + hour * 3_600_000 - 5.5 * 3_600_000).toISOString();
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

// ---------- hackathons
type Row = [title: string, organiser: string, city: string | null, state: string | null, mode: string, closes: number, starts: number, prize: string | null, art: number, line: string];
const rows: Row[] = [
  ["Build for Buses", "Pune Student Makers", "Pune", "Maharashtra", "in-person", 2, 16, "₹1,50,000 in prizes", 0, "36 hours. Fix the ride to college."],
  ["Monsoon Code Jam", "Coastline Coders", "Kochi", "Kerala", "in-person", 3, 12, "₹75,000 in prizes", 1, "Ideas for a wetter city."],
  ["Kisan Data Sprint", "Field Notes Club", null, null, "online", 4, 9, "₹1,00,000 in prizes", 2, "Small tools for small farms."],
  ["Night Owls 24", "Second Shift Society", "Bengaluru", "Karnataka", "in-person", 5, 20, "₹2,00,000 in prizes", 3, "Dusk to dusk. Snacks included."],
  ["Clinic in a Box", "Open Ward Collective", "Hyderabad", "Telangana", "hybrid", 6, 18, null, 4, "Health tools that work offline."],
  ["Paper to Pixel", "Third Bench Club", null, null, "online", 6, 8, "₹40,000 in prizes", 5, "Your first hackathon. Really."],
  ["Lantern Game Jam", "Small Games Circle", "Kolkata", "West Bengal", "in-person", 9, 25, "₹60,000 in prizes", 6, "Make a game in a weekend."],
  ["Clean Air Sprint", "Blue Sky Students", "Delhi", "Delhi", "hybrid", 11, 28, "₹1,20,000 in prizes", 7, "Measure it. Map it. Fix it."],
];
const palette = [["#14213d", "#ffb703", "#fb5607"], ["#023e5a", "#48cae4", "#caf0f8"], ["#1f5130", "#f4d35e", "#a7c957"], ["#231942", "#e0aaff", "#ff9e6d"], ["#e9f5f2", "#0f766e", "#f97066"], ["#fff1d6", "#e4572e", "#2e4057"], ["#3b0d2c", "#ff9b54", "#ffd6a5"], ["#dbeafe", "#1d4ed8", "#7dd3fc"]] as const;
const scene = [
  (a: string, b: string) => `<rect x="560" y="250" width="560" height="260" rx="52" fill="${a}"/><rect x="600" y="290" width="130" height="100" rx="18" fill="#fff" opacity=".92"/><rect x="752" y="290" width="130" height="100" rx="18" fill="#fff" opacity=".92"/><rect x="904" y="290" width="170" height="100" rx="18" fill="#fff" opacity=".92"/><rect x="560" y="430" width="560" height="26" fill="${b}"/><circle cx="690" cy="512" r="52" fill="#0b1324"/><circle cx="690" cy="512" r="22" fill="#fff"/><circle cx="990" cy="512" r="52" fill="#0b1324"/><circle cx="990" cy="512" r="22" fill="#fff"/><path d="M0 566H1200" stroke="${b}" stroke-width="10" stroke-dasharray="60 34"/>`,
  (a: string, b: string) => `<path d="M700 330a210 210 0 0 1 420 0Z" fill="${b}"/><path d="M910 330V520a42 42 0 0 1-84 0" fill="none" stroke="${b}" stroke-width="18" stroke-linecap="round"/>${[620, 700, 780, 1000, 1090, 1150].map((x, i) => `<path d="M${x} ${120 + (i % 3) * 44 + (i > 2 ? 290 : 0)}l-22 64" stroke="${a}" stroke-width="12" stroke-linecap="round"/>`).join("")}`,
  (a: string, b: string) => `<circle cx="990" cy="190" r="96" fill="${a}"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M520 ${430 + i * 46}Q860 ${330 + i * 52} 1240 ${420 + i * 46}" fill="none" stroke="${b}" stroke-width="20"/>`).join("")}`,
  (a: string, b: string) => `<circle cx="930" cy="250" r="140" fill="${a}"/><circle cx="990" cy="214" r="126" fill="#231942"/>${[600, 690, 780, 870, 960, 1050, 1140].map((x, i) => `<rect x="${x}" y="${430 - (i % 3) * 50}" width="74" height="260" fill="${b}" opacity="${0.55 + (i % 3) * 0.2}"/>`).join("")}`,
  (a: string, b: string) => `<rect x="640" y="210" width="430" height="320" rx="44" fill="${a}"/><rect x="770" y="150" width="170" height="90" rx="30" fill="none" stroke="${a}" stroke-width="26"/><path d="M855 280v180M765 370h180" stroke="#fff" stroke-width="52" stroke-linecap="round"/><circle cx="1090" cy="190" r="34" fill="${b}"/>`,
  (a: string, b: string) => `<path d="M620 480 1110 180 900 540 830 430Z" fill="${a}"/><path d="M830 430 1110 180 900 540Z" fill="${b}"/>${[0, 1, 2, 3].map((i) => `<rect x="${560 + i * 48}" y="${520 + (i % 2) * 40}" width="34" height="34" fill="${b}" opacity="${0.35 + i * 0.18}"/>`).join("")}`,
  (a: string, b: string) => [640, 850, 1050].map((x, i) => `<path d="M${x} 0v${110 + i * 46}" stroke="${b}" stroke-width="6"/><rect x="${x - 70}" y="${110 + i * 46}" width="140" height="190" rx="60" fill="${a}"/><rect x="${x - 24}" y="${150 + i * 46}" width="48" height="110" rx="24" fill="${b}"/>`).join(""),
  (a: string, b: string) => `<circle cx="760" cy="300" r="120" fill="#fff"/><circle cx="890" cy="260" r="150" fill="#fff"/><circle cx="1020" cy="320" r="110" fill="#fff"/><rect x="700" y="310" width="390" height="112" rx="56" fill="#fff"/><path d="M620 500H1000a44 44 0 1 0-44-44M700 560H1090" fill="none" stroke="${a}" stroke-width="22" stroke-linecap="round"/><circle cx="1110" cy="150" r="60" fill="${b}"/>`,
];
const font = (file: string) => readFileSync(`${ROOT}/app/node_modules/@expo-google-fonts/${file}`).toString("base64");
const FONTS = `@font-face{font-family:B;src:url(data:font/ttf;base64,${font("bricolage-grotesque/800ExtraBold/BricolageGrotesque_800ExtraBold.ttf")})}@font-face{font-family:I;src:url(data:font/ttf;base64,${font("inter/500Medium/Inter_500Medium.ttf")})}`;
const words = (s: string, max: number) => s.split(" ").reduce<string[]>((l, w) => (l.length && (l.at(-1)! + " " + w).length <= max ? [...l.slice(0, -1), `${l.at(-1)} ${w}`] : [...l, w]), []);
const poster = (i: number) => {
  const [title, organiser, , , , , , , art, line] = rows[i % rows.length]!;
  const [bg, a, b] = palette[art]!;
  const ink = parseInt(bg.slice(1, 3), 16) > 150 ? "#17171b" : "#ffffff";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><style>${FONTS}</style><rect width="1200" height="630" fill="${bg}"/>${scene[art]!(a, b)}<g fill="${ink}"><text x="64" y="92" font-family="I" font-size="28" opacity=".85">${organiser}</text>${words(title, 9).map((w, n) => `<text x="60" y="${200 + n * 92}" font-family="B" font-size="94" letter-spacing="-2">${w}</text>`).join("")}<text x="64" y="${words(title, 9).length * 92 + 180}" font-family="I" font-size="28">${words(line, 24).map((w, n) => `<tspan x="64" dy="${n ? 38 : 0}">${w}</tspan>`).join("")}</text></g></svg>`;
};
const themes = ["Transport", "Climate", "AI", "HealthTech", "Open innovation", "Education", "Games", "Environment"];
const event = (i: number) => {
  const [title, organiser, city, state, mode, closes, starts, prize, , line] = rows[i % rows.length]!;
  const far = i >= rows.length ? 14 + (i % 40) : 0; // the rest only make the count: they sit below the pictures
  return {
    id: `sample-${i}`, title, organiser, poster: far ? null : `https://posters.invalid/${i}.svg`, mode, venue: city && `Student Centre, ${city}`, city, state, country: "India", lat: null, lng: null,
    startsAt: day(starts + far, 9), endsAt: day(starts + far + 1, 18), registrationDeadline: day(closes + far, 23.5), isFree: i % 4 !== 3, teamMin: 1 + (i % 2), teamMax: 4, prize, audience: "Any student", description: line,
    links: [{ source: "sample", url: "https://example.com/" }], firstSeenAt: ago(9000), lastSeenAt: ago(60),
  };
};
const events = Array.from({ length: 340 }, (_, i) => event(i));
const brief = (i: number) => { const { id, title, poster, city, mode, startsAt, endsAt, registrationDeadline } = events[i]!; return { id, title, poster, city, mode, startsAt, endsAt, registrationDeadline }; };
const story = (i: number) => ({
  about: { text: `${rows[i]![9]}\n\nCome alone or with friends. Mentors stay through the night, and every team shows what it built on the last afternoon.`, source: "sample", url: "https://example.com/" },
  themes: [themes[i]!, "Open innovation"], eligibility: ["Students from any college"], prizes: ["First place: ₹75,000", "Best first-timers: ₹25,000"], rounds: [], joined: 214,
});

// ---------- people
const person = (name: string, roles: string[], skills: string[], college: string, city: string, best: string, reasons: string[], km: number, hello: string | null) => ({
  id: name.toLowerCase().replace(" ", "-"), name, picture: null, college, city, roles, skills, year: "3rd year", hacks: "1 to 3", goal: "To win", best, has: { github: true, linkedin: true }, reasons, events: [], km, hello,
});
const people = [
  person("Ravi Shah", ["Backend"], ["Node.js", "Python"], "City Engineering College", "Pune", "Won a campus hackathon", ["Has Backend, which your team wants", "Lives near you"], 6, null),
  person("Meera Nair", ["Mobile"], ["Flutter", "Kotlin"], "Lakeside Institute", "Mumbai", "Two apps on Google Play", ["Brings Mobile, which you don't do"], 119, "chat"),
  person("Kabir Das", ["ML/AI"], ["PyTorch"], "Riverside University", "Pune", "Runner-up at a health hack", ["Brings ML/AI, which you don't do"], 9, null),
  person("Tara Joshi", ["Frontend"], ["React"], "Hilltop College", "Nashik", "First hackathon last year", ["Also free at weekends"], 165, null),
  person("Farhan Ali", ["Hardware"], ["Arduino", "C++"], "North Gate College", "Bhopal", "Built a weather box", ["Brings Hardware, which you don't do"], 640, null),
  person("Isha Verma", ["Product"], ["Research"], "Old Town University", "Pune", "Led a team of four", ["Also here to win"], 4, null),
  person("Dev Menon", ["Backend"], ["Go", "SQL"], "Harbour College", "Kochi", "Two campus hackathons", ["Has Backend, which your team wants"], 980, null),
  person("Zoya Khan", ["Frontend"], ["Vue", "CSS"], "Garden City College", "Pune", "Runs the college website", ["Studies where you do"], 2, null),
  person("Arjun Rao", ["Mobile"], ["Swift"], "Lakeside Institute", "Mumbai", "One app on campus phones", ["Brings Mobile, which you don't do"], 119, null),
  person("Nila Bose", ["ML/AI"], ["Python"], "Eastern Science College", "Kolkata", "First hackathon", ["Brings ML/AI, which you don't do"], 1580, null),
];
const me = {
  ways: { google: true, github: true }, inbox: 0, answers: [], blocked: [],
  me: { id: "asha-rao", name: "Asha Rao", picture: null, ready: true, college: "Garden City College", city: "Pune", about: "Building something for buses.", skills: ["Figma"], roles: ["Design"], linkedin: null, site: null, year: "3rd year", hacks: "1 to 3", goal: "To win", time: "Weekends", headline: "Likes maps, buses and small tools", course: "B.Tech, Computer", languages: ["Hindi", "English"], interests: ["Climate"], achievements: [], projects: [], experience: [], certificates: [], pages: {}, contact: null, open: true, lookingFor: ["sample-0"], github: null, google: true },
};
const post = (id: string, topic: string, text: string, who: number | null, at: number, on: number, more: object = {}) => ({
  id, topic, text, at: ago(at), mine: false, name: who === null ? "A student" : people[who]!.name, picture: null, from: who === null ? null : people[who]!.college, user: who === null ? null : people[who]!.id, event: { id: `sample-${on}`, title: events[on]!.title }, tech: [], link: null, best: null, scores: null, likes: 0, liked: false, replies: 0, ...more,
});
const posts = [
  post("a", "Question", "First hackathon, and I'm coming alone. Do teams form there?", 3, 14, 0, { likes: 9, liked: true, replies: 6, best: "x" }),
  post("b", "Idea", "A bus tracker that needs nothing from the driver: phones on the bus report it. What would you do about empty buses?", 0, 52, 0, { tech: ["Maps", "Backend"], likes: 12, replies: 4 }),
  post("c", "Travel", "Taking the night train from Mumbai on Friday. Anyone sharing a cab from the station?", 1, 130, 0, { likes: 4, replies: 3 }),
  post("d", "Review", "Mentors stayed up with us all night. Bring your own extension cord.", null, 400, 3, { scores: { run: 5, mentors: 5, judging: 4, food: 4 }, likes: 7 }),
];
const rooms = [[0, 38, 12, true], [3, 27, 9, false], [6, 19, 6, false], [1, 14, 5, false]].map(([i, going, n, you]) => ({ event: brief(i as number), posts: n, going, you }));
const say = (id: string, mine: boolean, text: string, at: number) => ({ id, mine, text, at: ago(at), read: true });
const chat = { them: people[1], messages: [say("1", true, "Hi Meera! We have a design and a backend for Build for Buses, but nobody for the app. Want in?", 48), say("2", false, "Yes! I've been wanting to make a bus app since first year", 44), say("3", true, "Perfect. Can you do the live map in Flutter?", 41), say("4", false, "Easy. I'll have a rough one tonight", 39), say("5", true, "I'll share the screens by 8. Ravi has the backend", 12), say("6", false, "Great, see you both on Saturday", 5)] };
const team = { id: "t1", event: "sample-0", eventTitle: events[0]!.title, building: "A bus tracker for campus, with live crowding", wanted: ["Backend"], spots: 2, open: true, live: true, you: "", invite: "", owner: people[2], members: [people[2], people[3]], requests: [], invited: [] };

function answer(path: string, q: URLSearchParams): unknown {
  const [head, id] = path.split("/").map(decodeURIComponent);
  if (path === "events") return { updatedAt: ago(70), platforms: { sample: { name: "the official page" } }, events };
  if (head === "events") return story(Number(id!.slice(7)) % rows.length);
  if (path === "me") return me;
  if (path === "inbox") return { invites: [], requests: [], hellos: [], chats: [{ ...people[1], unread: 0, last: "Great, see you both on Saturday" }] };
  if (path === "people") return { people };
  if (head === "people") return people.find((p) => p.id === id);
  if (path === "teams") return { teams: [team], wanting: 14, room: 5 };
  if (path === "talk") return Object.fromEntries(events.slice(0, 8).map((e, i) => [e.id, { score: 31 - i * 3, comments: 9 - i }]));
  if (head === "talk") return { up: 31, down: 0, mine: 1, comments: [] };
  if (head === "chat") return chat;
  if (path === "community") return q.get("event") ? { posts: posts.slice(0, 3), next: null, rooms: [], room: { event: brief(0), posts: 12, going: 38, you: true, reviews: 0, scores: {} } } : { posts, next: null, rooms, room: null };
  return { events: [] };
}

// ---------- taking the pictures
const only = process.argv[2];
const browser = await chromium.launch();
const GLOW = "radial-gradient(60% 40% at 10% 0,#d9d2ff,transparent),radial-gradient(60% 40% at 95% 6%,#cfe4ff,transparent),radial-gradient(70% 40% at 80% 104%,#ffdbe6,transparent),#f6f6f7";
const plain = async (width: number, height: number, html: string, file: string, clear = false) => {
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  await page.setContent(`<style>${FONTS}*{margin:0;box-sizing:border-box}body{width:${width}px;height:${height}px;color:#17171b;overflow:hidden}</style>${html}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${OUT}/${file}`, omitBackground: clear });
  await page.context().close();
};
const mark = `data:image/png;base64,${readFileSync(`${ROOT}/app/assets/splash.png`).toString("base64")}`;

type Shot = [caption: string, path: string, then?: (p: Page) => Promise<unknown>, dark?: boolean];
const tap = (p: Page, name: string | RegExp) => p.getByRole("button", { name }).filter({ visible: true }).first().click();
const save = (p: Page) => p.evaluate(() => localStorage.setItem("saved", JSON.stringify(["sample-0", "sample-3", "sample-6", "sample-1"])));
const explore: Shot = ["Open hackathons,\nall in one place", "/"];
const page1: Shot = ["Dates, place and time left\nat a glance", "/event/sample-0"];
const saved: Shot = ["Save the ones you like,\nget a reminder in time", "/saved", async (p) => { await save(p); await p.reload(); }];
const filters: Shot = ["Filter by city, date,\ntheme and more", "/", (p) => tap(p, /filter/i)];
const find: Shot = ["Find the teammates\nyou are missing", "/people"];
const talk: Shot = ["Plan it together\nin a chat", "/chat/meera-nair"];
const wall: Shot = ["Ask students who\nare going too", "/community"];
const room: Shot = ["A discussion for\nevery hackathon", "/room?event=sample-0"];
const night: Shot = ["Easy on the eyes\nat 2 am", "/event/sample-3", undefined, true];

async function screen([, path, then, dark]: Shot, width: number, height: number, scale: number): Promise<Buffer> {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: dark ? "dark" : "light", permissions: ["notifications"], reducedMotion: "reduce", timezoneId: "Asia/Kolkata", locale: "en-IN" });
  await context.addInitScript(() => {
    if (window.top !== window) return;
    localStorage.setItem("vault:session", "sample");
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
  });
  await context.clock.install({ time: now });
  await context.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === "posters.invalid") return r.fulfill({ contentType: "image/svg+xml", headers: { "access-control-allow-origin": "*" }, body: poster(parseInt(u.pathname.slice(1))) });
    if (u.pathname.startsWith("/api/v1/")) return r.fulfill({ json: answer(u.pathname.slice(8), u.searchParams) });
    return u.origin === new URL(APP).origin ? r.continue() : r.abort(); // nothing from the outside gets into a picture
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => { console.error(path, e.message); process.exitCode = 1; });
  await page.goto(APP + path);
  await page.waitForTimeout(4500);
  await then?.(page);
  await page.waitForTimeout(then ? 4500 : 500);
  const png = await page.screenshot();
  await context.close();
  return png;
}

const jobs: (() => Promise<void>)[] = [];
if (!only || only === "phone")
  [explore, page1, saved, filters, find, talk, wall, night].forEach((shot, i) => jobs.push(async () => {
    const png = await screen(shot, 393, 700, 3);
    await plain(1080, 1920, `<body style="background:${GLOW};text-align:center"><h1 style="font:76px/1.08 B;letter-spacing:-2px;padding-top:92px;white-space:pre-line">${shot[0]}</h1><img src="data:image/png;base64,${png.toString("base64")}" style="position:absolute;left:108px;top:338px;width:864px;border-radius:44px;box-shadow:0 30px 70px rgba(40,30,90,.2)">`, `phone-${i + 1}.png`);
  }));
if (!only || only === "tablet") [explore, page1, filters, find, wall, room].forEach((shot, i) => jobs.push(async () => {
  const png = await screen(shot, 720, 1280, 2);
  await plain(1440, 2560, `<img src="data:image/png;base64,${png.toString("base64")}" width="1440">`, `tablet-${i + 1}.png`);
}));
if (!only || only === "banner") jobs.push(() => plain(1024, 500, `<body style="display:flex;align-items:center;justify-content:center;gap:56px;background:${GLOW}"><img src="${mark}" width="230"><div><h1 style="font:92px/1 B;letter-spacing:-3px;margin-bottom:18px">Hackzy</h1><p style="font:32px/1.35 I;color:#3f3f48">Find your next hackathon.<br>Find the team to build with.</p></div>`, "feature-graphic.png"));
// the rounded pixel keeps the see-through layer Google asks for; it rounds the corners far more by itself
if (!only || only === "icon") jobs.push(() => plain(512, 512, `<img src="data:image/png;base64,${readFileSync(`${ROOT}/app/assets/icon.png`).toString("base64")}" width="512" style="border-radius:1px">`, "icon-512.png", true));
await Promise.all([0, 1, 2].map(async () => { for (let job; (job = jobs.shift()); ) await job(); }));
await browser.close();
