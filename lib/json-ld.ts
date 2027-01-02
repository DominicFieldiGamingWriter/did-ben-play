import { BEN_PLAYER_NAME, BEN_SITE_NAME, absoluteUrl, getBenSiteUrl } from "./seo";
import { scoreLabel, type MatchRecord } from "./match-record";
import { displayCompetitionName, displayTeamName } from "./match-display";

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

const HOME_STADIUMS: Record<string, { name: string; locality: string; country: string }> = {
  "sheffield united": { name: "Bramall Lane", locality: "Sheffield", country: "GB" },
  burnley: { name: "Turf Moor", locality: "Burnley", country: "GB" },
  "derby county": { name: "Pride Park Stadium", locality: "Derby", country: "GB" },
  middlesbrough: { name: "Riverside Stadium", locality: "Middlesbrough", country: "GB" },
  "west bromwich albion": { name: "The Hawthorns", locality: "West Bromwich", country: "GB" },
  "blackburn rovers": { name: "Ewood Park", locality: "Blackburn", country: "GB" },
  "bristol city": { name: "Ashton Gate", locality: "Bristol", country: "GB" },
  "cardiff city": { name: "Cardiff City Stadium", locality: "Cardiff", country: "GB" },
  "charlton athletic": { name: "The Valley", locality: "London", country: "GB" },
  millwall: { name: "The Den", locality: "London", country: "GB" },
  portsmouth: { name: "Fratton Park", locality: "Portsmouth", country: "GB" },
  "preston north end": { name: "Deepdale", locality: "Preston", country: "GB" },
  "queens park rangers": { name: "Loftus Road", locality: "London", country: "GB" },
  southampton: { name: "St Mary's Stadium", locality: "Southampton", country: "GB" },
  "stoke city": { name: "bet365 Stadium", locality: "Stoke-on-Trent", country: "GB" },
  "swansea city": { name: "Swansea.com Stadium", locality: "Swansea", country: "GB" },
  watford: { name: "Vicarage Road", locality: "Watford", country: "GB" },
  "colchester united": { name: "JobServe Community Stadium", locality: "Colchester", country: "GB" },
  "fleetwood town": { name: "Highbury Stadium", locality: "Fleetwood", country: "GB" },
  "mansfield town": { name: "Field Mill", locality: "Mansfield", country: "GB" },
  wrexham: { name: "STōK Cae Ras", locality: "Wrexham", country: "GB" },
  "lincoln city": { name: "LNER Stadium", locality: "Lincoln", country: "GB" },
  chile: { name: "Estadio Nacional", locality: "Santiago", country: "CL" },
  canada: { name: "BMO Field", locality: "Toronto", country: "CA" },
  colombia: { name: "Estadio Metropolitano", locality: "Barranquilla", country: "CO" },
  mexico: { name: "Estadio Azteca", locality: "Mexico City", country: "MX" },
  "ee uu": { name: "Sports Illustrated Stadium", locality: "Harrison", country: "US" },
  usa: { name: "Sports Illustrated Stadium", locality: "Harrison", country: "US" }
};

function teamKey(name: string): string {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function isoStartDate(value: string): string {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : value;
}

const MATCH_VENUES: Record<number, { name: string; locality: string; country: string }> = {
  587775: { name: "Energizer Park", locality: "St. Louis", country: "US" },
  605985: { name: "Los Angeles Memorial Coliseum", locality: "Los Angeles", country: "US" },
  649928: { name: "Estadio Olímpico Pascual Guerrero", locality: "Cali", country: "CO" },
  654057: { name: "Estadio Monumental David Arellano", locality: "Santiago", country: "CL" }
};

function venueFromFixture(fixture: any, home: string, matchId = 0) {
  const override = MATCH_VENUES[matchId];
  if (override) return override;
  const venue = fixture?.venue && typeof fixture.venue === "object" ? fixture.venue : null;
  const name = String(venue?.name ?? fixture?.venue_name ?? fixture?.stadium ?? "").trim();
  const locality = String(venue?.city ?? venue?.address?.addressLocality ?? fixture?.venue_city ?? "").trim();
  const country = String(venue?.country ?? venue?.address?.addressCountry ?? fixture?.venue_country ?? "").trim();
  if (name && locality && country) {
    return { name, locality, country };
  }
  return HOME_STADIUMS[teamKey(home)] ?? { name: `${home} stadium`, locality: home, country: "GB" };
}

function competitionOrganizer(competition: string) {
  const label = competition.trim().toLowerCase();
  if (label.includes("fa cup")) return { name: "The FA", url: "https://www.thefa.com" };
  if (label.includes("copa america") || label.includes("copa américa") || label.includes("conmebol") || label.includes("world cup qualif")) {
    return { name: "CONMEBOL", url: "https://www.conmebol.com" };
  }
  if (label.includes("friendly") || label.includes("fifa") || label.includes("amistoso")) {
    return { name: "FIFA", url: "https://www.fifa.com" };
  }
  return { name: "EFL", url: "https://www.efl.com" };
}

function placeJsonLd(venue: { name: string; locality: string; country: string }) {
  return {
    "@type": "Place",
    name: venue.name,
    address: {
      "@type": "PostalAddress",
      addressLocality: venue.locality,
      addressCountry: venue.country
    }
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
  language: "es-cl" | "en-uk" = "en-uk",
  fixture: any = null
) {
  const organizer = competitionOrganizer(record.competition || "");
  const home = displayTeamName(record.home, language);
  const away = displayTeamName(record.away, language);
  const competition = record.competition ? displayCompetitionName(record.competition, language) : "";
  const localized = { ...record, home, away, competition };
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: `${home} vs ${away}`,
    startDate: isoStartDate(record.kickoff),
    eventStatus: "https://schema.org/EventCompleted",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    sport: "Football",
    url: pageUrl,
    location: placeJsonLd(venueFromFixture(fixture ?? record, record.home, record.id)),
    organizer: { "@type": "Organization", name: organizer.name, url: organizer.url },
    homeTeam: { "@type": "SportsTeam", name: home },
    awayTeam: { "@type": "SportsTeam", name: away },
    competitor: [
      { "@type": "SportsTeam", name: home },
      { "@type": "SportsTeam", name: away }
    ],
    description: sportsEventDescription(localized, language),
    ...(competition
      ? { superEvent: { "@type": "Event", name: competition } }
      : {})
  };
}

export function benUpcomingSportsEventJsonLd(
  fixture: any,
  language: "es-cl" | "en-uk",
  competition: string
) {
  const canonicalHome = String(fixture?.home?.name ?? fixture?.home_team?.name ?? fixture?.home_team_name ?? "").trim();
  const canonicalAway = String(fixture?.away?.name ?? fixture?.away_team?.name ?? fixture?.away_team_name ?? "").trim();
  const home = displayTeamName(canonicalHome, language);
  const away = displayTeamName(canonicalAway, language);
  const localizedCompetition = displayCompetitionName(competition, language);
  const kickoff = String(fixture?.time?.kickoff_at ?? fixture?.date ?? fixture?.event_date ?? fixture?.kickoff ?? "");
  const organizer = competitionOrganizer(competition);
  const description = language === "es-cl"
    ? `${home} recibe a ${away} en ${localizedCompetition}.`
    : `${home} host ${away} in ${localizedCompetition}.`;
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: `${home} vs ${away}`,
    startDate: isoStartDate(kickoff),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    sport: "Football",
    location: placeJsonLd(venueFromFixture(fixture, canonicalHome, Number(fixture?.id ?? fixture?.event_id) || 0)),
    organizer: { "@type": "Organization", name: organizer.name, url: organizer.url },
    homeTeam: { "@type": "SportsTeam", name: home },
    awayTeam: { "@type": "SportsTeam", name: away },
    description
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
