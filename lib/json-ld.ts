import { BEN_PLAYER_NAME, BEN_SITE_NAME, absoluteUrl, getBenSiteUrl } from "./seo";
import { scoreLabel, type MatchRecord } from "./match-record";

export function benPersonJsonLd() {
  const siteUrl = getBenSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: BEN_PLAYER_NAME,
    alternateName: ["Ben Brereton", "Big Ben"],
    jobTitle: "Footballer",
    nationality: ["Chile", "England"],
    url: siteUrl,
    memberOf: [
      { "@type": "SportsTeam", name: "Sheffield United", sport: "Football" },
      { "@type": "SportsTeam", name: "Chile", sport: "Football" }
    ]
  };
}

export function benWebsiteJsonLd() {
  const siteUrl = getBenSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: BEN_SITE_NAME,
    url: siteUrl,
    inLanguage: ["es-CL", "en-GB"],
    description:
      "Did Ben Brereton Díaz play? Latest appearance, minutes, goals, assists and Chile or club match stats."
  };
}

export function benFaqJsonLd(items: Array<{ question: string; answer: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer }
    }))
  };
}

function sportsEventDescription(record: MatchRecord, language: "es-cl" | "en-uk"): string {
  const score = scoreLabel(record);
  const match = `${record.home} vs ${record.away}${score ? ` (${score})` : ""}`;
  if (language === "es-cl") {
    if (record.statusType === "unknown") {
      return `${BEN_PLAYER_NAME} tiene una participación no confirmada en ${match}.`;
    }
    return record.played
      ? `${BEN_PLAYER_NAME} jugó en ${match}.`
      : `${BEN_PLAYER_NAME} no jugó en ${match}.`;
  }
  return `${BEN_PLAYER_NAME} ${
    record.statusType === "unknown"
      ? "has an unconfirmed appearance"
      : record.played
        ? "played"
        : "did not play"
  } in ${match}.`;
}

export function benSportsEventJsonLd(
  record: MatchRecord,
  pageUrl: string,
  language: "es-cl" | "en-uk" = "en-uk"
) {
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: `${record.home} vs ${record.away}`,
    startDate: record.kickoff,
    eventStatus: "https://schema.org/EventCompleted",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    sport: "Football",
    url: pageUrl,
    homeTeam: { "@type": "SportsTeam", name: record.home },
    awayTeam: { "@type": "SportsTeam", name: record.away },
    competitor: [
      { "@type": "SportsTeam", name: record.home },
      { "@type": "SportsTeam", name: record.away }
    ],
    description: sportsEventDescription(record, language),
    ...(record.competition
      ? { superEvent: { "@type": "SportsEvent", name: record.competition } }
      : {})
  };
}

export function jsonLdScript(data: unknown) {
  return JSON.stringify(data);
}

export function matchPageUrl(slug: string, language: "es-cl" | "en-uk") {
  const path = language === "en-uk" ? `/en-uk/matches/${slug}` : `/matches/${slug}`;
  return absoluteUrl(path);
}

export function benBreadcrumbJsonLd(
  language: "es-cl" | "en-uk",
  matchName: string,
  matchUrl: string
) {
  const siteUrl = getBenSiteUrl();
  const homePath = language === "en-uk" ? "/en-uk" : "/";
  const matchesPath = language === "en-uk" ? "/en-uk/matches" : "/matches";
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: language === "es-cl" ? "Inicio" : "Home",
        item: absoluteUrl(homePath, siteUrl)
      },
      {
        "@type": "ListItem",
        position: 2,
        name: language === "es-cl" ? "Partidos" : "Matches",
        item: absoluteUrl(matchesPath, siteUrl)
      },
      {
        "@type": "ListItem",
        position: 3,
        name: matchName,
        item: matchUrl
      }
    ]
  };
}
