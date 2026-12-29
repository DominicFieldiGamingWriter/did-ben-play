export const WAITING_FOR_OFFICIAL_LINEUP_ES = "Esperando la alineación oficial.";
export const WAITING_FOR_OFFICIAL_LINEUP_EN = "Waiting for the official line-up.";

export function visitorLineupFallback(language: "es-cl" | "en-uk"): string {
  return language === "es-cl" ? WAITING_FOR_OFFICIAL_LINEUP_ES : WAITING_FOR_OFFICIAL_LINEUP_EN;
}

export function isDiagnosticLineupReason(reason: string | null | undefined): boolean {
  const value = String(reason ?? "").trim();
  if (!value) return true;
  return /BSD|completeness or freshness|lineup data is incomplete|official lineup|official team sheet|predicted team news|verified, complete starting XI|player list is incomplete|has not been checked yet|provider has not confirmed|feed could not be reached|feed has not|feed reports team news/i.test(
    value
  );
}
