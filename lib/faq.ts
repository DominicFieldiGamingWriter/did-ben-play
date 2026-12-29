export function benFaqItems(language: "es-cl" | "en-uk") {
  if (language === "es-cl") {
    return [
      {
        question: "¿Jugó Ben Brereton Díaz?",
        answer:
          "Did Ben Play responde si Ben jugó su último partido por Sheffield United o por la Roja, con minutos, goles, asistencias y tarjetas cuando esos datos están confirmados."
      },
      {
        question: "¿Dónde veo los minutos de Ben?",
        answer:
          "Los minutos del último partido aparecen en la portada. El historial de partidos y las estadísticas de temporada están en las páginas de partidos y estadísticas."
      },
      {
        question: "¿El sitio cubre partidos de Chile?",
        answer:
          "Sí. Cuando el último partido confirmado es de la selección chilena, la portada y la ficha del partido muestran esa aparición junto con los partidos de club."
      },
      {
        question: "¿De dónde salen los datos?",
        answer:
          "Los datos de partidos vienen de la API de fútbol BSD y se guardan en caché para mostrar el último resultado, las alineaciones y las estadísticas del jugador."
      }
    ];
  }

  return [
    {
      question: "Did Ben Brereton Díaz play?",
      answer:
        "Did Ben Play answers whether Ben played his latest match for Sheffield United or Chile, including minutes, goals, assists and cards when those details are confirmed."
    },
    {
      question: "Where can I see Ben Brereton Díaz minutes?",
      answer:
        "The homepage shows the latest appearance. Match pages and the season stats page list minutes, goals, assists and cards for completed matches with confirmed data."
    },
    {
      question: "Does the site cover Chile matches?",
      answer:
        "Yes. When the latest confirmed match is for Chile, the homepage and match page show that appearance alongside club fixtures."
    },
    {
      question: "Where does the match data come from?",
      answer:
        "Match data comes from the BSD football API and is cached so the site can show the latest result, line-ups and player statistics."
    }
  ];
}
