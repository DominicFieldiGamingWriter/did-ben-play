import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const proxySource = readFileSync(new URL("../proxy.ts", import.meta.url), "utf8");
const matcherMatch = proxySource.match(/"(\/\(\(\?!api\|[^"]+)"/);
assert.ok(matcherMatch, "proxy.ts must export a matcher");
const matcher = matcherMatch[1].replaceAll("\\\\", "\\");
const matcherPattern = new RegExp(`^${matcher}$`);

function matches(pathname) {
  return matcherPattern.test(pathname);
}

test("proxy matcher is limited to page routes", () => {
  assert.equal(matcher, "/((?!api|_next/static|_next/image|.*\\..*).*)");
  assert.equal(proxySource.includes("/:path*"), false);
});

test("proxy still runs on bilingual pages, maintenance, and match URLs", () => {
  for (const pathname of [
    "/",
    "/en-uk",
    "/about",
    "/en-uk/about",
    "/matches",
    "/en-uk/matches",
    "/matches/2026-07-25-rotherham-united-vs-sheffield-united-219351",
    "/en-uk/matches/2026-07-25-rotherham-united-vs-sheffield-united-219351",
    "/maintenance",
    "/this-page-does-not-exist",
    "/en-uk/this-page-does-not-exist"
  ]) {
    assert.equal(matches(pathname), true, pathname);
  }
});

test("proxy skips API routes, Next internals, and files with extensions", () => {
  for (const pathname of [
    "/api/health",
    "/api/refresh",
    "/_next/static/chunks/app.js",
    "/_next/image",
    "/favicon.ico",
    "/robots.txt",
    "/sitemap.xml",
    "/og-ben.jpg",
    "/icon.svg",
    "/apple-icon.png",
    "/llms.txt"
  ]) {
    assert.equal(matches(pathname), false, pathname);
  }
});
