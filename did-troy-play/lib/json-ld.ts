import { TROY_PLAYER_NAME, TROY_SITE_NAME, absoluteUrl, getTroySiteUrl } from "./seo";
import { scoreLabel, type MatchRecord } from "./match-record";

export function troyPersonJsonLd() {
  const siteUrl = getTroySiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: TROY_PLAYER_NAME,
    jobTitle: "Footballer",
    nationality: "Ireland",
    birthDate: "2002-02-04",
    url: siteUrl,
    memberOf: [
      { "@type": "SportsTeam", name: "Real Betis", sport: "Football" },
      { "@type": "SportsTeam", name: "Republic of Ireland", sport: "Football" }
    ]
  };
}

export function troyWebsiteJsonLd() {
  const siteUrl = getTroySiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: TROY_SITE_NAME,
    url: siteUrl,
    inLanguage: "en-IE",
    description:
      "Did Troy Parrott play? Latest appearance, minutes, goals, assists and Ireland or Real Betis match stats."
  };
}

export function troyFaqJsonLd(items: Array<{ question: string; answer: string }>) {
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

export function troySportsEventJsonLd(record: MatchRecord, pageUrl: string) {
  const score = scoreLabel(record);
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
    description: `${TROY_PLAYER_NAME} ${record.played ? "played" : "did not play"} in ${record.home} vs ${record.away}${score ? ` (${score})` : ""}.`,
    ...(record.competition
      ? { superEvent: { "@type": "SportsEvent", name: record.competition } }
      : {})
  };
}

export function jsonLdScript(data: unknown) {
  return JSON.stringify(data);
}

export function matchPageUrl(slug: string) {
  return absoluteUrl(`/matches/${slug}`);
}
