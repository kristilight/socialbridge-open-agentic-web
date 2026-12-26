import test from "node:test";
import assert from "node:assert/strict";
import { parseTopicRequest, searchOfficialSources } from "../api/search.js";

const origins = ["https://foreigners.vilnius.lt", "https://www.kursuok.lt", "https://redcross.lt"];
const libraryOrigin = "https://lnb.lt";
const response = body => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
const feedResponse = body => new Response(`<rss version="2.0"><channel>${body}</channel></rss>`, {
  headers: { "content-type": "application/rss+xml" },
});
const feedItem = (title, url, date = "Wed, 11 Nov 2026 09:51:04 +0200") =>
  `<item><title><![CDATA[${title}]]></title><link>${url}</link><pubDate>${date}</pubDate></item>`;
const item = (origin, path = "/program", title = "English course") => ({
  type: "post", subtype: "naujiena_en", title, url: origin + path,
});

test("accepts only a single fixed topic, never an arbitrary user query", () => {
  for (const topic of ["english","learning","support","volunteering","russian","career","family"]) {
    assert.deepEqual(parseTopicRequest({ method: "GET", url: "/api/search?topic=" + topic }), { topic });
  }
  for (const url of [
    "/api/search", "/api/search?topic=Name%20Address", "/api/search?topic=english&query=secret",
    "/api/search?topic=english&topic=english", "/api/search?topic=constructor", "/api/search?topic=__proto__",
    "/api/search?topic=english#fragment", "//[", "//offsite.invalid/api/search?topic=english",
    "https://foreigners.vilnius.lt/api/search?topic=english",
  ]) {
    assert.equal(parseTopicRequest({ method: "GET", url }).status, 400, url);
  }
  assert.equal(parseTopicRequest({ method: "POST", url: "/api/search?topic=english" }).status, 405);
  assert.equal(parseTopicRequest({ method: "GET", url: "/api/search?topic=english", headers: { "content-length": "20" } }).status, 400);
});

test("queries only fixed official sources with anonymous bounded read and filters misleading hits", async () => {
  const calls = [];
  const result = await searchOfficialSources("english", {
    fetchImpl: async (target, options) => {
      const url = new URL(target);
      calls.push({ url, options });
      if (url.origin === libraryOrigin) return feedResponse("");
      return response([
        item(url.origin),
        item(url.origin),
        item(url.origin, "/russian", "Russian course"),
        item("https://offlist.invalid"),
        item(url.origin.replace("https://", "https://secret@")),
        item(url.origin, "/query?private=1"),
        item(url.origin, "/wp-json/wp/v2/search"),
        item(url.origin, "/safe#section", "<b>English</b> &amp; practice"),
      ]);
    },
  });
  assert.deepEqual(calls.map(call => call.url.origin).sort(), [...origins, libraryOrigin].sort());
  for (const { url, options } of calls) {
    if (url.origin === libraryOrigin) {
      assert.equal(url.href, libraryOrigin + "/en/news?format=feed&type=rss");
    } else {
      assert.equal(url.pathname, "/wp-json/wp/v2/search");
      assert.ok(["English", "anglų"].includes(url.searchParams.get("search")));
    }
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.referrerPolicy, "no-referrer");
    assert.deepEqual(options.headers, { Accept: url.origin === libraryOrigin ? "application/rss+xml" : "application/json" });
    assert.ok(options.signal instanceof AbortSignal);
  }
  assert.equal(result.liveWebSearch, true);
  assert.equal(result.simulated, false);
  assert.ok(Number.isFinite(Date.parse(result.searchedAt)));
  assert.equal(result.results.length, 6);
  assert.equal(result.results.filter(record => record.title === "English & practice").length, 3);
  assert.ok(result.results.every(record => record.status === "lead" && !record.url.includes("#") && record.sourceLanguage === "en"));
  assert.deepEqual(result.sources.map(source => [source.status, source.count]), [["ok", 2], ["ok", 2], ["ok", 2], ["ok", 0]]);
});

test("reports provider outages individually and preserves successful results", async () => {
  const result = await searchOfficialSources("support", {
    fetchImpl: async target => {
      const { origin } = new URL(target);
      if (origin === origins[0]) return response([item(origin, "/support", "Support for newcomers")]);
      if (origin === origins[1]) return new Response("maintenance", { status: 503 });
      throw new Error("network unavailable");
    },
  });
  assert.deepEqual(result.sources.map(source => [source.status, source.count]), [["ok", 1], ["unavailable", 0], ["unavailable", 0]]);
  assert.equal(result.results.length, 1);
});

test("empty, malformed, redirected and oversized source responses stay distinguishable", async () => {
  const result = await searchOfficialSources("english", {
    maxBytes: 512,
    fetchImpl: async target => {
      const { origin } = new URL(target);
      if (origin === origins[0]) return response([]);
      if (origin === origins[1]) return response({ invalid: true });
      if (origin === libraryOrigin) return feedResponse("");
      return response([item(origin, "/large", "a".repeat(2000))]);
    },
  });
  assert.deepEqual(result.sources.map(source => [source.status, source.count]), [["ok", 0], ["unavailable", 0], ["unavailable", 0], ["ok", 0]]);
  assert.deepEqual(result.results, []);
  const allFailed = await searchOfficialSources("english", {
    fetchImpl: async () => {
      const redirected = response([]);
      Object.defineProperty(redirected, "redirected", { value: true });
      return redirected;
    },
  });
  assert.ok(allFailed.sources.every(source => source.status === "unavailable"));
  assert.deepEqual(allFailed.results, []);
});

test("caps the number of unverified leads even when the provider ignores per_page", async () => {
  const result = await searchOfficialSources("english", {
    fetchImpl: async target => new URL(target).origin === libraryOrigin
      ? feedResponse(Array.from({ length: 10 }, (_, index) => feedItem("English course", libraryOrigin + "/en/news/course-" + index)).join(""))
      : response(Array.from({ length: 10 }, (_, index) => item(new URL(target).origin, "/course-" + index))),
  });
  assert.equal(result.results.length, 16);
  assert.ok(result.sources.every(source => source.count === 4));
});

test("library lead keeps its publication date, rejects hostile URLs/irrelevant titles and serves only relevant topics", async () => {
  const calls = [];
  const fetchImpl = async target => {
    const url = new URL(target);
    calls.push(url.origin);
    if (url.origin !== libraryOrigin) return response([]);
    return feedResponse([
      feedItem("English Discussion Club", libraryOrigin + "/en/news/club"),
      feedItem("English Discussion Club", libraryOrigin + "/en/news/club"),
      feedItem("English Discussion Club", "https://offlist.invalid/en/news/club"),
      feedItem("English Discussion Club", libraryOrigin + "/outside-news"),
      feedItem("English Discussion Club", libraryOrigin + "/en/news/club?secret=1"),
      feedItem("Library holiday hours", libraryOrigin + "/en/news/holiday"),
      feedItem("English class, undated notice", libraryOrigin + "/en/news/undated", "invalid-date"),
    ].join(""));
  };
  const english = await searchOfficialSources("english", { fetchImpl });
  assert.equal(english.sources.at(-1).status, "ok");
  assert.deepEqual(english.results, [
    { title: "English Discussion Club", url: libraryOrigin + "/en/news/club", source: "National Library of Lithuania", sourceLanguage: "en", publishedAt: "2026-11-11T07:51:04.000Z", status: "lead" },
    { title: "English class, undated notice", url: libraryOrigin + "/en/news/undated", source: "National Library of Lithuania", sourceLanguage: "en", status: "lead" },
  ]);
  calls.length = 0;
  await searchOfficialSources("support", { fetchImpl });
  assert.ok(!calls.includes(libraryOrigin));
  calls.length = 0;
  const learning = await searchOfficialSources("learning", { fetchImpl });
  assert.ok(calls.includes(libraryOrigin));
  assert.ok(learning.results.some(result => result.title === "English Discussion Club"));
});
