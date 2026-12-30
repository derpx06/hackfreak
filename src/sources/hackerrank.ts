import type { Source } from "../lib/source.ts";

const time = (seconds: unknown) => (typeof seconds === "number" && seconds > 0 ? new Date(seconds * 1000).toISOString() : null);

/** Only /contests itself: robots.txt closes the pages under it. Orchestrate is its hackathon; the other contests are puzzles. */
export default {
  async list({ http }) {
    const html = await http.text("https://www.hackerrank.com/contests");
    const data = JSON.parse(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "null");
    const contests = data?.props?.pageProps?.dehydrateState?.queries?.map((q: any) => q.state?.data).find((d: any) => Array.isArray(d) && d[0]?.epoch_starttime);
    if (!contests) throw new Error("unexpected response: no contests on hackerrank");
    return contests;
  },
  parse(row) {
    if (row.ended || !/orchestrate|hackathon/i.test(row.name)) return null;
    return {
      url: `https://www.hackerrank.com/contests/${row.slug}`,
      title: `HackerRank ${row.name.replace(/'(\d\d)$/, " 20$1")}`,
      organiser: "HackerRank",
      mode: "online",
      startsAt: time(row.epoch_starttime),
      endsAt: time(row.epoch_endtime),
    };
  },
} satisfies Source;
