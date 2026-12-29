export function benSiteNavLabels(language: "es-cl" | "en-uk") {
  return language === "es-cl"
    ? {
        home: "Inicio",
        matches: "Partidos",
        stats: "Temporada",
        faq: "Preguntas",
        about: "Perfil",
        privacy: "Privacidad"
      }
    : {
        home: "Home",
        matches: "Matches",
        stats: "Season",
        faq: "FAQ",
        about: "About",
        privacy: "Privacy"
      };
}
