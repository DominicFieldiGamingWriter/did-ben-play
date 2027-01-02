import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { equivalentLanguagePath, benLanguagePaths, benOgImage } from "../lib/seo.ts";
import { benSportsEventJsonLd, benUpcomingSportsEventJsonLd } from "../lib/json-ld.ts";
import { latestPlayedFromPlayerPage } from "../lib/ben-latest-status.ts";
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

test("old Southampton fallback match URLs permanently redirect in both languages", () => {
  const proxy = readFileSync(new URL("../proxy.ts", import.meta.url), "utf8");
  assert.match(proxy, /2026-08-08-colchester-united-vs-southampton-4926016": "2026-08-08-colchester-united-vs-southampton-212745"/);
  assert.match(proxy, /2026-08-16-watford-vs-southampton-4911101": "2026-08-16-watford-vs-southampton-213983"/);
  assert.match(proxy, /2026-08-22-southampton-vs-stoke-city-4911086": "2026-08-22-southampton-vs-stoke-city-213993"/);
  assert.match(proxy, /2026-08-25-southampton-vs-west-ham-united-5016487": "2026-08-25-southampton-vs-west-ham-united-587798"/);
  assert.match(proxy, /NextResponse\.redirect\(destination, 301\)/);
  assert.match(proxy, /friendlyMatch\[1\] \?\? ""/);
});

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
  assert.match(jsonLd, /jugó en/);
  assert.match(jsonLd, /no jugó en/);
  assert.match(jsonLd, /absoluteUrl\(homePath, siteUrl\)/);
  assert.match(detail, /benBreadcrumbJsonLd/);
  assert.match(detail, /benSportsEventJsonLd\(match, pageUrl, language\)/);
});

function assertSportsEvent(event, language) {
  assert.equal(event["@type"], "SportsEvent");
  assert.match(event.startDate, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/);
  assert.equal(event.location["@type"], "Place");
  assert.ok(event.location.name);
  assert.ok(event.location.address.addressLocality);
  assert.ok(event.location.address.addressCountry);
  assert.equal(event.organizer["@type"], "Organization");
  assert.ok(event.organizer.name);
  assert.match(event.organizer.url, /^https:\/\//);
  assert.ok(event.description);
  assert.equal(event.homeTeam["@type"], "SportsTeam");
  assert.equal(event.awayTeam["@type"], "SportsTeam");
  assert.match(event.eventStatus, /^https:\/\/schema\.org\/Event/);
  if (language === "es-cl") assert.match(event.description, /jugó|recibe|participación/);
  else assert.match(event.description, /played|host|appearance/);
}

test("SportsEvent JSON-LD includes location, organizer and description in both languages", () => {
  const record = {
    id: 214264,
    slug: "2027-01-01-burnley-vs-sheffield-united-214264",
    kickoff: "2027-01-01T17:30:00+00:00",
    home: "Burnley",
    away: "Sheffield United",
    homeScore: 4,
    awayScore: 2,
    competition: "Championship",
    trackedTeam: "Sheffield United",
    opponent: "Burnley",
    played: true,
    started: true,
    minutes: 62,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    appearanceSummary: "Started.",
    statusType: "started"
  };
  for (const language of ["es-cl", "en-uk"]) {
    const event = benSportsEventJsonLd(record, "https://www.didbenplay.com/matches/example", language);
    assertSportsEvent(event, language);
    assert.equal(event.location.name, "Turf Moor");
    assert.equal(event.organizer.name, "EFL");
  }

  const upcoming = benUpcomingSportsEventJsonLd({
    date: "2027-01-09T15:00:00+00:00",
    league_id: 39,
    venue_id: 211,
    home: { name: "Sheffield United" },
    away: { name: "Lincoln City" }
  }, "es-cl", "FA Cup");
  assertSportsEvent(upcoming, "es-cl");
  assert.equal(upcoming.organizer.name, "The FA");
  assert.equal(upcoming.location.name, "Bramall Lane");
  assert.equal(upcoming.eventStatus, "https://schema.org/EventScheduled");
  assert.equal(eventSuperType(benSportsEventJsonLd(record, "https://www.didbenplay.com/matches/example", "en-uk")), "Event");
});

function eventSuperType(event) {
  return event.superEvent?.["@type"];
}

test("SportsEvent venue overrides and Spanish team names stay localised", () => {
  const overrides = [
    [587775, "USA", "Chile", "Energizer Park", "St. Louis", "US", "EE. UU."],
    [605985, "Mexico", "Chile", "Los Angeles Memorial Coliseum", "Los Angeles", "US", "México"],
    [649928, "Colombia", "Chile", "Estadio Olímpico Pascual Guerrero", "Cali", "CO", "Colombia"],
    [654057, "Chile", "Colombia", "Estadio Monumental David Arellano", "Santiago", "CL", "Chile"]
  ];
  for (const [id, home, away, venue, locality, country, spanishHome] of overrides) {
    const record = {
      id,
      slug: `match-${id}`,
      kickoff: "2026-10-07T02:30:00+00:00",
      home,
      away,
      homeScore: 1,
      awayScore: 0,
      competition: "International friendly",
      trackedTeam: "Chile",
      opponent: home === "Chile" ? away : home,
      played: true,
      started: true,
      minutes: 90,
      goals: 0,
      assists: 0,
      yellowCards: 0,
      redCards: 0,
      appearanceSummary: "Started.",
      statusType: "started"
    };
    const spanish = benSportsEventJsonLd(record, "https://www.didbenplay.com/matches/example", "es-cl");
    const english = benSportsEventJsonLd(record, "https://www.didbenplay.com/en-uk/matches/example", "en-uk");
    assert.equal(spanish.location.name, venue);
    assert.equal(spanish.location.address.addressLocality, locality);
    assert.equal(spanish.location.address.addressCountry, country);
    assert.equal(english.location.name, venue);
    assert.equal(spanish.homeTeam.name, spanishHome);
    assert.equal(english.homeTeam.name, home);
    assert.match(spanish.description, new RegExp(spanishHome));
    assert.equal(spanish.superEvent["@type"], "Event");
  }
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

  assert.match(footer, /Copyright © \{copyrightYear\} Did Ben Play/);
  assert.match(footer, /new Date\(\)\.getFullYear\(\)/);
  assert.doesNotMatch(footer, /Copyright © 2026 Did Ben Play/);
  assert.match(footer, /<FooterNav language=\{language\} \/>/);
  assert.ok(footer.indexOf("footerCopyright") < footer.indexOf("<FooterNav"));
  assert.match(innerPage, /<SiteFooter language=\{language\} \/>/);
  assert.match(homepage, /<SiteFooter language=\{initialLanguage\} \/>/);
  assert.match(footerNav, /benSiteNavLabels/);
  assert.match(footerNav, /href === homeHref \|\| href !== pathname/);
  assert.match(footerNav, /window\.scrollTo\(\{ top: 0, left: 0, behavior: "smooth" \}\)/);
});

test("footer Facebook icon and follow text link to the Did Ben Play page in both languages", () => {
  const footer = readFileSync(new URL("../app/site-footer.tsx", import.meta.url), "utf8");
  const language = readFileSync(new URL("../lib/ben-language.ts", import.meta.url), "utf8");
  const innerPage = readFileSync(new URL("../app/inner-page.tsx", import.meta.url), "utf8");
  const notFound = readFileSync(new URL("../app/not-found-page.tsx", import.meta.url), "utf8");
  const homepage = readFileSync(new URL("../app/ben-play-page.tsx", import.meta.url), "utf8");

  assert.match(footer, /https:\/\/www\.facebook\.com\/profile\.php\?id=61597964285778/);
  assert.match(footer, /className=\{mockup\.footerFacebookIcon\}/);
  assert.match(footer, /className=\{mockup\.footerFacebookText\}/);
  assert.equal((footer.match(/target="_blank"/g) ?? []).length, 2);
  assert.equal((footer.match(/rel="noopener noreferrer"/g) ?? []).length, 2);
  assert.match(footer, /aria-label=\{facebookLabel\}/);
  assert.match(footer, /<a[\s\S]*footerFacebookIcon[\s\S]*<\/a>/);
  assert.match(footer, /<a[\s\S]*footerFacebookText[\s\S]*<\/a>/);
  assert.doesNotMatch(footer, /<span className=\{mockup\.footerFacebookIcon\}/);
  assert.doesNotMatch(footer, /<span className=\{mockup\.footerFacebookText\}/);
  assert.match(language, /facebookFollowLabel: "Follow Did Ben Play on Facebook"/);
  assert.match(language, /facebookFollowLabel: "Sigue a Did Ben Play en Facebook"/);
  assert.match(language, /followFacebook: "Follow on Facebook"/);
  assert.match(language, /followFacebook: "Síguenos en Facebook"/);
  assert.match(innerPage, /<SiteFooter language=\{language\} \/>/);
  assert.match(notFound, /<SiteFooter language=\{language\} \/>/);
  assert.match(homepage, /<SiteFooter language=\{initialLanguage\} \/>/);
});

test("homepage footers keep Inicio and Home while other current pages stay omitted", () => {
  const footerNav = readFileSync(new URL("../app/footer-nav.tsx", import.meta.url), "utf8");
  const siteNav = readFileSync(new URL("../app/site-nav.tsx", import.meta.url), "utf8");

  assert.match(footerNav, /href: paths\.home, label: labels\.home/);
  assert.match(footerNav, /return href === homeHref \|\| href !== pathname/);
  assert.doesNotMatch(siteNav, /paths\.home/);
  assert.doesNotMatch(siteNav, /labels\.home/);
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

test("share cards stay on the language happy image for every result", () => {
  const spanishHome = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
  const englishHome = readFileSync(new URL("../app/en-uk/page.tsx", import.meta.url), "utf8");
  const metadata = readFileSync(new URL("../lib/page-metadata.ts", import.meta.url), "utf8");
  const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");

  assert.equal(benOgImage("es-cl").url, "/og-ben.jpg");
  assert.equal(benOgImage("en-uk").url, "/og-ben-en-uk.jpg");
  assert.match(spanishHome, /benOgImage\("es-cl"\)/);
  assert.match(englishHome, /benOgImage\("en-uk"\)/);
  assert.match(metadata, /benOgImage\(language\)/);
  assert.match(layout, /benOgImage\(language\)/);
  assert.doesNotMatch(spanishHome, /og-ben-serious/);
  assert.doesNotMatch(englishHome, /og-ben-serious/);
  assert.doesNotMatch(metadata, /og-ben-serious/);
  assert.doesNotMatch(spanishHome, /includes\("serious"\)/);
  assert.doesNotMatch(englishHome, /includes\("serious"\)/);
});

test("apple touch icons and bilingual OG files match the approved assets", () => {
  const appleApp = readFileSync(new URL("../app/apple-icon.png", import.meta.url));
  const applePublic = readFileSync(new URL("../public/apple-touch-icon.png", import.meta.url));
  const spanishOg = readFileSync(new URL("../public/og-ben.jpg", import.meta.url));
  const englishOg = readFileSync(new URL("../public/og-ben-en-uk.jpg", import.meta.url));

  assert.equal(appleApp.equals(applePublic), true);
  assert.equal(appleApp.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), true);
  assert.equal(spanishOg.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])), true);
  assert.equal(englishOg.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])), true);
  assert.equal(spanishOg.equals(englishOg), false);
});

test("subpage headers reuse the homepage latest-status hero in both languages", () => {
  const innerPage = readFileSync(new URL("../app/inner-page.tsx", import.meta.url), "utf8");
  const header = readFileSync(new URL("../app/ben-site-header.tsx", import.meta.url), "utf8");
  const homepage = readFileSync(new URL("../app/ben-play-page.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../app/mockup/mockup.module.css", import.meta.url), "utf8");

  assert.equal(
    latestPlayedFromPlayerPage({
      last_fixture: { player_status: { played: true } }
    }),
    true
  );
  assert.equal(
    latestPlayedFromPlayerPage({
      last_fixture: { player_status: { played: false } }
    }),
    false
  );
  assert.match(innerPage, /getBenLatestPlayed/);
  assert.match(innerPage, /titleAsHomeLink/);
  assert.match(header, /<p className=\{styles\.brandTitle\}>/);
  assert.match(header, /href=\{homeHref\}/);
  assert.match(header, /language === "en-uk" \? "\/en-uk" : "\/"/);
  assert.match(header, /¿JUGÓ <span>BEN<\/span>\?/);
  assert.match(header, /DID <span>BEN<\/span> PLAY\?/);
  assert.match(header, /language === "es-cl" \? getBenTranslation\(language, "yes"\) : "YES"/);
  assert.match(header, /language === "es-cl" \? getBenTranslation\(language, "no"\) : "NO"/);
  assert.match(homepage, /<BenSiteHeader language=\{initialLanguage\} latestPlayed=\{latestPlayed\} \/>/);
  assert.match(css, /\.answerPillYes \{ color:#0039A6; \}/);
  assert.match(css, /\.answerPillNo \{ color:#d9303f; \}/);
  assert.match(css, /\.brandHomeLink/);
});

test("FAQ pages omit the match-data source question in both languages", () => {
  const faq = readFileSync(new URL("../lib/faq.ts", import.meta.url), "utf8");
  const faqPage = readFileSync(new URL("../app/faq-page.tsx", import.meta.url), "utf8");

  assert.doesNotMatch(faq, /Where does the match data come from\?/);
  assert.doesNotMatch(faq, /¿De dónde salen los datos\?/);
  assert.doesNotMatch(faq, /BSD football API/);
  assert.doesNotMatch(faq, /API de fútbol BSD/);
  assert.match(faqPage, /benFaqJsonLd\(items\)/);
  assert.match(faqPage, /benFaqItems\(language\)/);
});

test("last-match labels and footer copyright meet the raised contrast colours", () => {
  const css = readFileSync(new URL("../app/mockup/mockup.module.css", import.meta.url), "utf8");

  assert.match(css, /\.cardDetail \{ margin-top:6px; color:#52647b;/);
  assert.match(css, /\.nextMatchPanel \.cardDetail \{ color:#52647b; \}/);
  assert.match(css, /\.matchDetailHeading \{ margin-bottom:8px; color:#52647b;/);
  assert.match(css, /\.matchDetailSide span \{ color:#52647b;/);
  assert.match(css, /\.appearanceGrid span \{ color:#52647b;/);
  assert.match(css, /\.appearanceHighlights span \{ color:#52647b;/);
  assert.match(css, /\.footerCopyright,\n\.footerCopyright strong \{\n  display:block;[\s\S]*color:#596174;/);
  assert.match(css, /\.nextMatchPanel \.odd span \{ color:#52647b; font-size:10px; \}/);
  assert.match(css, /\.playerOddsCta \{[\s\S]*background:#d52b1e;[\s\S]*color:#fff;/);
  assert.doesNotMatch(css, /\.cardDetail \{ margin-top:6px; color:#8491a3;/);
  assert.doesNotMatch(css, /\.matchDetailHeading \{ margin-bottom:8px; color:#718096;/);
  assert.doesNotMatch(css, /color:#667085;/);
});

test("standalone CTA buttons are centred on desktop and full width on mobile", () => {
  const css = readFileSync(new URL("../app/mockup/mockup.module.css", import.meta.url), "utf8");
  const homepage = readFileSync(new URL("../app/ben-play-page.tsx", import.meta.url), "utf8");
  const playerOdds = readFileSync(new URL("../app/player-odds-card.tsx", import.meta.url), "utf8");
  const share = readFileSync(new URL("../app/share-widget.module.css", import.meta.url), "utf8");

  assert.match(css, /\.benAffiliateLink \{[\s\S]*width:fit-content;[\s\S]*max-width:100%;[\s\S]*margin:14px auto 0;[\s\S]*text-align:center;/);
  assert.match(css, /\.playerOddsFooter \{[\s\S]*flex-direction:column;[\s\S]*align-items:center;[\s\S]*justify-content:center;/);
  assert.doesNotMatch(css, /\.playerOddsFooter \{[\s\S]*justify-content:flex-end;/);
  assert.match(css, /\.playerOddsCta \{[\s\S]*width:fit-content;[\s\S]*max-width:100%;[\s\S]*text-align:center;/);
  assert.match(css, /@media \(max-width:760px\) \{[\s\S]*\.playerOddsCta \{[\s\S]*width:100%;[\s\S]*\.benAffiliateLink \{[\s\S]*width:100%;/);
  assert.match(homepage, /className=\{styles\.benAffiliateLink\}/);
  assert.match(playerOdds, /className=\{styles\.playerOddsCta\}/);
  assert.match(homepage, /https:\/\/bw-prm\.com\/generic-sport\/\?p=%2Fregistration%2F&s1=didbenplay&s2=ben-bet-button&id=3tre/);
  assert.doesNotMatch(share, /benAffiliateLink|playerOddsCta/);
});

test("mobile nav keeps one line and larger touch targets", () => {
  const css = readFileSync(new URL("../app/seo-pages.module.css", import.meta.url), "utf8");
  assert.match(css, /@media \(max-width: 414px\) \{[\s\S]*flex-wrap: nowrap;[\s\S]*min-height: 44px;/);
  assert.match(css, /white-space: nowrap;/);
  assert.doesNotMatch(css, /gap: 8px 2px;/);
});

test("inner-page labels, dates, captions and breadcrumbs use the raised contrast greys", () => {
  const css = readFileSync(new URL("../app/seo-pages.module.css", import.meta.url), "utf8");

  assert.match(css, /\.meta \{\n  color: #52647b;/);
  assert.match(css, /\.stat span \{\n  color: #52647b;/);
  assert.match(css, /\.empty \{\n  color: #52647b;/);
  assert.match(css, /\.breadcrumbs \{[\s\S]*color: #52647b;/);
  assert.doesNotMatch(css, /#7084a1/);
  assert.doesNotMatch(css, /#8190a5/);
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
