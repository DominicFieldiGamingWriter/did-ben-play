import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { equivalentLanguagePath, benLanguagePaths } from "../lib/seo.ts";
import { matchNeighbors, matchBreadcrumbName } from "../lib/match-record.ts";
import {
  hubLastModified,
  matchLastModified,
  snapshotUpdatedAt
} from "../lib/sitemap-dates.ts";
import {
  visitorLineupFallback,
  isDiagnosticLineupReason,
  WAITING_FOR_OFFICIAL_LINEUP_EN,
  WAITING_FOR_OFFICIAL_LINEUP_ES
} from "../lib/lineup-copy.ts";

const matches = [
  {
    id: 3,
    slug: "2026-12-26-sheffield-united-vs-middlesbrough-3",
    kickoff: "2026-12-26T15:00:00Z",
    home: "Sheffield United",
    away: "Middlesbrough",
    competition: "Championship"
  },
  {
    id: 2,
    slug: "2026-12-18-west-bromwich-albion-vs-sheffield-united-2",
    kickoff: "2026-12-18T15:00:00Z",
    home: "West Bromwich Albion",
    away: "Sheffield United",
    competition: "Championship"
  },
  {
    id: 1,
    slug: "2026-12-12-sheffield-united-vs-burnley-1",
    kickoff: "2026-12-12T15:00:00Z",
    home: "Sheffield United",
    away: "Burnley",
    competition: "Championship"
  },
  {
    id: 4,
    slug: "2026-11-17-chile-vs-colombia-4",
    kickoff: "2026-11-17T15:00:00Z",
    home: "Chile",
    away: "Colombia",
    competition: "Friendly International"
  }
];

test("language switcher maps every equivalent Spanish and English route", () => {
  const routes = [
    ["/", "/en-uk"],
    ["/matches", "/en-uk/matches"],
    ["/stats", "/en-uk/stats"],
    ["/faq", "/en-uk/faq"],
    ["/about", "/en-uk/about"],
    ["/privacy", "/en-uk/privacy"],
    ["/matches/2026-12-26-sheffield-united-vs-middlesbrough-3", "/en-uk/matches/2026-12-26-sheffield-united-vs-middlesbrough-3"]
  ];

  for (const [spanish, english] of routes) {
    assert.equal(equivalentLanguagePath(spanish, "es-cl"), spanish);
    assert.equal(equivalentLanguagePath(spanish, "en-uk"), english);
    assert.equal(equivalentLanguagePath(english, "es-cl"), spanish);
    assert.equal(equivalentLanguagePath(english, "en-uk"), english);
  }

  assert.equal(equivalentLanguagePath("/en-uk/", "en-uk"), "/en-uk");
  assert.equal(benLanguagePaths("en-uk").home, "/en-uk");
});

test("match pages expose previous, next and related matches", () => {
  const latest = matchNeighbors(matches, matches[0].slug);
  assert.equal(latest.next, null);
  assert.equal(latest.previous?.id, 2);
  assert.equal(latest.related.length >= 2, true);
  assert.equal(latest.related.some((match) => match.id === 3), false);

  const middle = matchNeighbors(matches, matches[1].slug);
  assert.equal(middle.next?.id, 3);
  assert.equal(middle.previous?.id, 1);
});

test("match breadcrumbs use localized home and matches labels", () => {
  const jsonLd = readFileSync(new URL("../lib/json-ld.ts", import.meta.url), "utf8");
  const detail = readFileSync(new URL("../app/match-detail.tsx", import.meta.url), "utf8");

  assert.equal(matchBreadcrumbName(matches[0]), "Sheffield United vs Middlesbrough");
  assert.match(jsonLd, /@type": "BreadcrumbList"/);
  assert.match(jsonLd, /language === "es-cl" \? "Inicio" : "Home"/);
  assert.match(jsonLd, /language === "es-cl" \? "Partidos" : "Matches"/);
  assert.match(jsonLd, /absoluteUrl\(homePath, siteUrl\)/);
  assert.match(detail, /benBreadcrumbJsonLd/);
});

test("sitemap lastmod uses match and snapshot timestamps instead of request time", () => {
  const snapshot = {
    updated_at: "2026-12-27T10:00:00.000Z",
    last_full_refresh_at: "2026-12-27T09:00:00.000Z"
  };
  const updatedAt = snapshotUpdatedAt(snapshot);
  const latest = matchLastModified(matches[0], { snapshotUpdatedAt: updatedAt, isLatest: true });
  const older = matchLastModified(matches[1]);
  const home = hubLastModified("home", { latestMatch: matches[0], snapshotUpdatedAt: updatedAt });
  const faq = hubLastModified("faq");

  assert.equal(latest?.toISOString(), "2026-12-27T10:00:00.000Z");
  assert.equal(older?.toISOString(), "2026-12-18T15:00:00.000Z");
  assert.equal(home?.toISOString(), "2026-12-27T10:00:00.000Z");
  assert.equal(faq?.toISOString(), "2026-12-29T16:17:55.000Z");
});

test("pre-match lineup fallback copy is visitor-facing in Spanish and English", () => {
  assert.equal(visitorLineupFallback("es-cl"), WAITING_FOR_OFFICIAL_LINEUP_ES);
  assert.equal(visitorLineupFallback("en-uk"), WAITING_FOR_OFFICIAL_LINEUP_EN);
  assert.equal(WAITING_FOR_OFFICIAL_LINEUP_ES, "Esperando la alineación oficial.");
  assert.equal(WAITING_FOR_OFFICIAL_LINEUP_EN, "Waiting for the official line-up.");
  assert.equal(
    isDiagnosticLineupReason("BSD marked the lineup confirmed, but the team sheet failed completeness or freshness checks."),
    true
  );

  const sources = [
    "../lib/status.ts",
    "../app/api/lineup-status/route.ts",
    "../app/selection-status-card.tsx",
    "../lib/football-jobs.ts"
  ].map((path) => readFileSync(new URL(path, import.meta.url), "utf8"));
  for (const source of sources) {
    assert.doesNotMatch(source, /BSD marked the lineup confirmed/);
  }
});

test("site footer includes language-aware page links below the copyright", () => {
  const footer = readFileSync(new URL("../app/site-footer.tsx", import.meta.url), "utf8");
  const footerNav = readFileSync(new URL("../app/footer-nav.tsx", import.meta.url), "utf8");
  const innerPage = readFileSync(new URL("../app/inner-page.tsx", import.meta.url), "utf8");
  const homepage = readFileSync(new URL("../app/ben-play-page.tsx", import.meta.url), "utf8");

  assert.match(footer, /Copyright © 2026 Did Ben Play/);
  assert.match(footer, /<FooterNav language=\{language\} \/>/);
  assert.ok(footer.indexOf("footerCopyright") < footer.indexOf("<FooterNav"));
  assert.match(innerPage, /<SiteFooter language=\{language\} \/>/);
  assert.match(homepage, /<SiteFooter language=\{initialLanguage\} \/>/);
  assert.match(footerNav, /benSiteNavLabels/);
  assert.match(footerNav, /normalisePath\(link\.href\) !== pathname/);
});

test("site navigation and footer use concise Season and About labels", () => {
  const labels = readFileSync(new URL("../lib/site-nav-labels.ts", import.meta.url), "utf8");
  const siteNav = readFileSync(new URL("../app/site-nav.tsx", import.meta.url), "utf8");
  const footerNav = readFileSync(new URL("../app/footer-nav.tsx", import.meta.url), "utf8");

  assert.match(siteNav, /benSiteNavLabels/);
  assert.match(footerNav, /benSiteNavLabels/);
  assert.match(labels, /stats: "Season"/);
  assert.match(labels, /about: "About"/);
  assert.match(labels, /stats: "Temporada"/);
  assert.match(labels, /about: "Perfil"/);
  assert.match(labels, /home: "Home"/);
  assert.match(labels, /home: "Inicio"/);
  assert.doesNotMatch(labels, /Season stats/);
  assert.doesNotMatch(labels, /About Ben/);
  assert.doesNotMatch(labels, /Sobre Ben/);
  assert.doesNotMatch(labels, /Estadísticas/);
});

test("homepage titles and BetWinner affiliate links stay unchanged", () => {
  const homepage = readFileSync(new URL("../app/ben-play-page.tsx", import.meta.url), "utf8");
  const spanishHome = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
  const englishHome = readFileSync(new URL("../app/en-uk/page.tsx", import.meta.url), "utf8");

  assert.match(spanishHome, /title: \{ absolute: "¿Jugó Ben Brereton Díaz\?" \}/);
  assert.match(englishHome, /title: \{ absolute: "Did Ben Brereton Díaz play\?" \}/);
  assert.match(homepage, /https:\/\/bw-prm\.com\/generic-sport\/\?p=%2Fregistration%2F&s1=didbenplay&s2=ben-bet-button&id=3tre/);
  assert.doesNotMatch(homepage, /Open the permanent page/);
});
