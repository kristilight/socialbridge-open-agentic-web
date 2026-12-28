import { describe, expect, it, vi } from "vitest";
import { normalizeSearchQuery, normalizeSearchResults } from "./search.js";
import { searchLiveWeb } from "./live-search";

describe("live opportunity search boundary", () => {
  it("accepts a short non-identifying need and location", () => {
    expect(normalizeSearchQuery("free English lessons Vilnius")).toEqual({ query: "free English lessons Vilnius" });
  });

  it("rejects email, phone, URL and oversized input before it reaches search", () => {
    expect(normalizeSearchQuery("classes for anna@example.org").error).toBe("personal_data_not_allowed");
    expect(normalizeSearchQuery("classes +370 612 34567").error).toBe("personal_data_not_allowed");
    expect(normalizeSearchQuery("https://example.org/programs").error).toBe("personal_data_not_allowed");
    expect(normalizeSearchQuery("a".repeat(201)).error).toBe("invalid_query");
  });

  it("keeps only secure web results and bounds untrusted snippets", () => {
    const results = normalizeSearchResults([
      { url: "https://example.org/course#apply", title: " Course ", content: "An opportunity" },
      { url: "javascript:alert(1)", title: "Injected" },
      { url: "http://example.org/course", title: "Insecure" },
    ]);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ title: "Course", url: "https://example.org/course", domain: "example.org" });
  });

  it("uses same-origin server search and ignores non-HTTPS result links", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ query: "English Vilnius", searchedAt: "2026-12-18T00:00:00.000Z", results: [
      { title: "Real page", url: "https://example.org", domain: "example.org", excerpt: "Official programme", publishedAt: null },
      { title: "Unsafe", url: "javascript:alert(1)", domain: "bad", excerpt: "", publishedAt: null },
    ] }), { status: 200, headers: { "Content-Type": "application/json" } }));
    const result = await searchLiveWeb("English Vilnius", fetchImpl);
    expect(fetchImpl).toHaveBeenCalledWith("/api/search", expect.objectContaining({ method: "POST", credentials: "omit", cache: "no-store" }));
    expect(result.results.map((item) => item.title)).toEqual(["Real page"]);
  });
});
