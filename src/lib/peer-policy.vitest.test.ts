import {expect, it, vi} from "vitest";
import {allowed,sessions} from "./peer-handoff";

it("rechecks both deny lists, link version and policy before any demo exchange",async()=>{
  const s=sessions[0];
  const links={version:1,networks:{social_helper:{language_partner:s.origin+"/"+s.network}}};
  const manifest:{allowed_peers:string[];peer_policy?:object}={allowed_peers:[s.origin],peer_policy:{mode:"closed"}};
  vi.stubGlobal("location",{origin:"http://127.0.0.1:5196"});
  vi.stubGlobal("fetch",async(path:string)=>Response.json(path==="/links.json"?links:manifest));
  try{
    expect(await allowed(s)).toBe(true);
    for(const policy of [undefined,{mode:"open"},{mode:"closed",deny_origins:[s.origin]},
      {mode:"closed",deny_origins:[],denied_origins:[s.origin+"/path"]},
      {mode:"closed",deny_origins:"invalid"},{mode:"closed",denied_origins:["not-a-url"]}]){
      manifest.peer_policy=policy;
      expect(await allowed(s)).toBe(false);
    }
    manifest.peer_policy={mode:"closed"};
    manifest.allowed_peers.push("not-an-origin");
    expect(await allowed(s)).toBe(false);
    manifest.allowed_peers.pop();
    links.version=2;
    expect(await allowed(s)).toBe(false);
    links.version=1;
    links.networks.social_helper.language_partner=s.origin+"/other";
    expect(await allowed(s)).toBe(false);
  } finally {vi.unstubAllGlobals();}
});
