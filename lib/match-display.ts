export type DisplayLanguage = "es-cl" | "en-uk";

const SPANISH_TEAM_NAMES: Record<string, string> = {
  mexico: "México",
  usa: "EE. UU.",
  "united states": "EE. UU.",
  "united states of america": "EE. UU.",
  usmnt: "EE. UU.",
  canada: "Canadá",
  brazil: "Brasil",
  brasil: "Brasil",
  peru: "Perú",
  japan: "Japón",
  "south korea": "Corea del Sur",
  "korea republic": "Corea del Sur",
  "korea dpr": "Corea del Norte",
  "north korea": "Corea del Norte",
  germany: "Alemania",
  spain: "España",
  france: "Francia",
  italy: "Italia",
  netherlands: "Países Bajos",
  holland: "Países Bajos",
  belgium: "Bélgica",
  switzerland: "Suiza",
  croatia: "Croacia",
  denmark: "Dinamarca",
  sweden: "Suecia",
  norway: "Noruega",
  poland: "Polonia",
  ukraine: "Ucrania",
  turkey: "Turquía",
  turkiye: "Turquía",
  greece: "Grecia",
  "czech republic": "Chequia",
  czechia: "Chequia",
  romania: "Rumania",
  hungary: "Hungría",
  ireland: "Irlanda",
  "republic of ireland": "Irlanda",
  "northern ireland": "Irlanda del Norte",
  scotland: "Escocia",
  wales: "Gales",
  england: "Inglaterra",
  "united kingdom": "Reino Unido",
  morocco: "Marruecos",
  egypt: "Egipto",
  tunisia: "Túnez",
  algeria: "Argelia",
  nigeria: "Nigeria",
  ghana: "Ghana",
  cameroon: "Camerún",
  senegal: "Senegal",
  "south africa": "Sudáfrica",
  australia: "Australia",
  "new zealand": "Nueva Zelanda",
  "saudi arabia": "Arabia Saudita",
  iran: "Irán",
  iraq: "Irak",
  qatar: "Catar",
  "united arab emirates": "Emiratos Árabes Unidos",
  china: "China",
  "china pr": "China",
  india: "India",
  panama: "Panamá",
  "costa rica": "Costa Rica",
  honduras: "Honduras",
  jamaica: "Jamaica",
  haiti: "Haití",
  "el salvador": "El Salvador",
  guatemala: "Guatemala",
  uruguay: "Uruguay",
  paraguay: "Paraguay",
  bolivia: "Bolivia",
  ecuador: "Ecuador",
  venezuela: "Venezuela",
  argentina: "Argentina",
  colombia: "Colombia",
  chile: "Chile"
};

const SPANISH_COMPETITION_NAMES: Record<string, string> = {
  championship: "Championship",
  "sky bet championship": "Championship",
  "efl championship": "Championship",
  "english league championship": "Championship",
  "efl cup": "Copa de la Liga",
  "league cup": "Copa de la Liga",
  "carabao cup": "Copa de la Liga",
  "english league cup": "Copa de la Liga",
  "fa cup": "FA Cup",
  "premier league": "Premier League",
  "friendly international": "Amistoso internacional",
  "international friendly": "Amistoso internacional",
  "international friendly games": "Amistoso internacional",
  "fifa international friendly": "Amistoso internacional",
  "world cup": "Copa del Mundo",
  "fifa world cup": "Copa del Mundo",
  "copa america": "Copa América",
  "copa américa": "Copa América",
  "nations league": "Liga de Naciones",
  "concacaf nations league": "Liga de Naciones de la Concacaf"
};

function normaliseLabel(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function displayTeamName(name: unknown, language: DisplayLanguage): string {
  const raw = String(name ?? "").trim();
  if (!raw || language !== "es-cl") return raw;
  return SPANISH_TEAM_NAMES[normaliseLabel(raw)] ?? raw;
}

const ENGLISH_COMPETITION_NAMES: Record<string, string> = {
  "efl cup": "Carabao Cup",
  "league cup": "Carabao Cup",
  "carabao cup": "Carabao Cup",
  "english league cup": "Carabao Cup",
  "friendly international": "International friendly",
  "international friendly": "International friendly",
  "international friendly games": "International friendly",
  "fifa international friendly": "International friendly"
};

export function canonicalCompetitionName(name: unknown): string {
  const raw = String(name ?? "").trim();
  if (!raw) return "";
  return ENGLISH_COMPETITION_NAMES[normaliseLabel(raw)] ?? raw;
}

export function displayCompetitionName(name: unknown, language: DisplayLanguage): string {
  const canonical = canonicalCompetitionName(name);
  if (!canonical) return canonical;
  if (language !== "es-cl") return canonical;
  return SPANISH_COMPETITION_NAMES[normaliseLabel(canonical)] ?? SPANISH_COMPETITION_NAMES[normaliseLabel(name)] ?? canonical;
}

export function displayMatchNames<T extends { home: string; away: string; opponent?: string; competition?: string }>(
  match: T,
  language: DisplayLanguage
): T {
  return {
    ...match,
    home: displayTeamName(match.home, language),
    away: displayTeamName(match.away, language),
    opponent: match.opponent ? displayTeamName(match.opponent, language) : match.opponent,
    competition: match.competition ? displayCompetitionName(match.competition, language) : match.competition
  };
}
