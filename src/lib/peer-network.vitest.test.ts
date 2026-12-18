import { describe, expect, it } from "vitest";
import { fetchPeerArtifacts } from "./peer-network.mjs";

const origin = "https://northstar.example";
const manifest = { brand: "Northstar (simulation)", networks: [{ name: "language_programs" }] };
const network = { tools: [{ function: { description: "Synthetic demo advisor" }, instructions: "Facts are fixtures." }] };
const catalog = { notice: "SIMULATED demo data", updatedAt: "2026-12-18", opportunities: [{ id: "course", provider: "Northstar simulation", category: "English course", title: "Beginner English", place: "Vilnius", schedule: "Tuesdays", duration: "six weeks", cost: "free only in the demo", language: "English", criteria: ["Adults 18+"], confidence: "Synthetic fixture", source: "fixture N-1", updated: "2026-12-18", capacity: 4, agent: "language_programs" }] };
const response = (data: unknown) => ({ ok: true, status: 200, json: async () => data }) as Response;

describe("public peer network boundary", () => {
  it("loads exact network artifacts without sending credentials", async () => {
    const calls: RequestInit[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => { calls.push(init || {}); const url = String(input); return response(url.endsWith("agent-manifest.json") ? manifest : url.endsWith(".network.json") ? network : catalog); }) as typeof fetch;
    const peer = await fetchPeerArtifacts({ url: `${origin}/language_programs`, allowlistedOrigins: [origin], fetchImpl });
    expect(peer.opportunities).toHaveLength(1);
    expect(peer.opportunities[0].id).toBe("course");
    expect(calls).toHaveLength(3);
    expect(calls.every((call) => call.credentials === "omit" && call.cache === "no-store")).toBe(true);
  });
  it("refuses an unlisted origin before fetch", async () => {
    const fetchImpl = (() => { throw new Error("must not be called"); }) as typeof fetch;
    await expect(fetchPeerArtifacts({ url: "https://unlisted.example/network", allowlistedOrigins: [origin], fetchImpl })).rejects.toThrow("not allow-listed");
  });
});
