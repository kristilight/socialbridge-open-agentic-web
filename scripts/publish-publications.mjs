import {readFile} from "node:fs/promises";
import {encodeFeed,releases,tag,validateFeed} from "../src/lib/publication-feed.mjs";

const data=await validateFeed(JSON.parse(await readFile(new URL("../coverage/publication-candidate.json",import.meta.url))));
const body=encodeFeed(data);
if(Date.now()-Date.parse(data.retrievedAt)>3600000 || Date.now()-Date.parse(data.proof.checkedAt)>3600000)
  throw Error("Run a fresh capture before publishing");
console.log("Validated seven topics and the pinned evidence passage",data.retrievedAt);
if(process.argv.includes("--publish")){
  if(process.env.GITHUB_REPOSITORY!=="kristilight/socialbridge-open-agentic-web" ||
     process.env.GITHUB_REF!=="refs/heads/main" || !process.env.GH_TOKEN)
    throw Error("Publication requires the main workflow");
  const headers={Accept:"application/vnd.github+json",Authorization:"Bearer "+process.env.GH_TOKEN};
  const options={headers,redirect:"error",credentials:"omit",signal:AbortSignal.timeout(20000)};
  const existing=await fetch(releases+"/tags/"+tag,options);
  const create=existing.status===404;
  let endpoint=releases;
  if(!create){
    if(!existing.ok)throw Error("Unable to check feed "+existing.status);
    const previous=await existing.json();
    if(previous.tag_name!==tag || !previous.prerelease || previous.draft ||
       !Number.isSafeInteger(previous.id) || !previous.body?.startsWith("SocialBridge v1\n"))
      throw Error("Unexpected release at reserved tag");
    endpoint+="/"+previous.id;
  }
  const result=await fetch(endpoint,{...options,method:create?"POST":"PATCH",
    headers:{...headers,"Content-Type":"application/json"},
    body:JSON.stringify(create?{body,tag_name:tag,target_commitish:process.env.GITHUB_SHA,
      make_latest:"false",prerelease:true,name:"SocialBridge public source cache (machine-readable)"}:{body})});
  if(!result.ok)throw Error("Feed write failed "+result.status);
  if((await result.json()).body!==body)throw Error("Verify the feed before retrying");
  console.log("Published dated source cache");
}
