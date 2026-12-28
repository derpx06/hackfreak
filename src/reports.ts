/** Read the reports people have sent, and act on them: `npm run reports`, `npm run reports -- ban <user id>`, `-- done <report id>`. */
import { ban, reports } from "./people.ts";
import { closeCache, database } from "./store.ts";

const [command, id] = process.argv.slice(2);
const db = await database();
try {
  if (command === "ban" && id) console.log((await ban(db, id)) ? "Banned: signed out, delisted, and their teams removed." : "No such user.");
  else if (command === "done" && id) console.log((await reports(db).updateOne({ _id: id }, { $set: { done: true } })).matchedCount ? "Marked done." : "No such report.");
  else {
    const open = await reports(db).find({ done: false }, { sort: { at: 1 } }).toArray();
    console.log(open.length ? `${open.length} open` : "No open reports.");
    for (const r of open) {
      console.log(`\nreport ${r._id}  ${r.at}\nabout  ${JSON.stringify(r.name)}  (user ${r.user})\nby     user ${r.by}\nreason ${JSON.stringify(r.reason)}`);
      // quoted, so that nothing typed by a stranger can act on the terminal
      for (const m of r.messages) console.log(`  ${m.from === r.user ? "them    " : "reporter"} ${m.at}  ${JSON.stringify(m.text)}`);
    }
  }
} finally {
  await closeCache();
}
