import test from "node:test";
import assert from "node:assert/strict";
import { refresh, sources } from "./refresh-scout.mjs";
const now = new Date("2026-12-27T13:00:00Z");
const fixture = {id:sources[0].id,sourceUrl:sources[0].url,checkedAt:"2026-12-18",cost:"Free learning materials",facets:{registrationRoute:"public-access"}};
const page = async () => "LearnEnglish is for adult learners. All the learning materials on LearnEnglish are free of charge. You don't need to have a LearnEnglish account to access them. If you're aged 18 or over";
test("reviewed facts advance once, retaining the previous check", async () => {
  const update = await refresh({opportunities:[fixture]},page,now);
  assert.equal(update.opportunities[0].history[0].checkedAt,fixture.checkedAt);
  assert.equal(update.opportunities[0].checkedAt,"2026-12-27");
  assert.deepEqual(await refresh(update,page,now),update);
});
for (const [label, rows, read] of [
  ["expired",[{...fixture,registrationDeadline:"2026-12-26T23:59:59Z"}],page],
  ["duplicate",[fixture,fixture],page],
  ["conflict",[{...fixture,cost:"Paid"}],page],
  ["outage",[fixture],async()=>{throw Error("offline")}],
  ["layout",[fixture],async()=>"<html/>"],
  ["closed",[fixture],async()=>await page()+" Registration is closed"],
]) test("retain prior evidence on "+label,async()=>{
  const snapshot = structuredClone(rows);
  await assert.rejects(refresh({opportunities:rows},read,now));
  assert.deepEqual(rows,snapshot);
});
