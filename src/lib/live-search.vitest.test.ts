import { describe, expect, it, vi } from "vitest";
import { inferLiveTopic, searchOfficialSources } from "./live-search";

const response = {
  liveWebSearch: true, simulated: false, searchedAt: "2026-12-26T00:00:00Z", topic: "english",
  results: [{title:"Example official publication",url:"https://foreigners.vilnius.lt/en/lithuanian-language/",source:"Vilnius",status:"lead"}],
  sources: [{source:"Vilnius",status:"ok",count:1},{source:"Kursuok",status:"unavailable",count:0}],
};

describe("live official search client", () => {
  it("reduces free text to a fixed topic and sends no text or profile", async () => {
    const topic = inferLiveTopic("free English classes in Vilnius private text");
    const fetchImpl = vi.fn(async () => Response.json(response));
    const result = await searchOfficialSources(topic, undefined, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledWith("/api/search?topic=english", {
      method:"GET",signal:undefined,cache:"no-store",credentials:"omit",redirect:"error",
    });
    expect(result.results[0].status).toBe("lead");
    expect(result.sources[1].status).toBe("unavailable");
  });
  it("fails closed on unsafe lead URLs and unknown topics", async () => {
    const fetchImpl = vi.fn(async () => Response.json({...response,results:[{...response.results[0],url:"https://other.invalid/example"}]}));
    await expect(searchOfficialSources("english",undefined,fetchImpl)).rejects.toThrow("Invalid official search entry");
    await expect(searchOfficialSources("other" as never,undefined,fetchImpl)).rejects.toThrow("Invalid search topic");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
it("keeps dated publications separate and rejects mismatched publisher links", async()=>{
  const data={...response,sources:[{source:"Vilnius",status:"unavailable",count:0}],results:[],
    snapshot:{retrievedAt:response.searchedAt,sources:["Vilnius"],results:[{source:"Vilnius",
      title:"Example",status:"lead",url:"https://vilnius.lt/naujienos/example"}]}};
  const get=()=>searchOfficialSources("english",undefined,async()=>Response.json(data));
  expect((await get()).results).toEqual([]);
  expect((await get()).snapshot?.results).toHaveLength(1);
  data.snapshot.results[0].url="https://vilnius.lt.example.org/naujienos/example";
  await expect(get()).rejects.toThrow();
});
