import { createClient } from "@supabase/supabase-js";
import SelectionStatus from "./selection-status";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Fixture = Record<string, any>;
type PageData = {
  player_id?: number | null;
  player_name?: string | null;
  team_name?: string | null;
  team_logo?: string | null;
  player_photo?: string | null;
  last_fixture?: Fixture | null;
  next_fixtures?: Fixture[] | null;
  player_status?: Record<string, any> | null;
  updated_at?: string | null;
};

function firstValue(...values: any[]) {
  return values.find(v => v !== null && v !== undefined && String(v).trim() !== "");
}

function teamName(f: Fixture | null, side: "home" | "away") {
  if (!f) return "—";
  return String(firstValue(
    f[side + "_name"], f[side + "_team_name"], f[side + "_team"]?.name,
    f[side]?.name, f.teams?.[side]?.name, f[side + "_team_name"]
  ) ?? "—");
}

function score(f: Fixture | null) {
  if (!f) return "–";
  const home = firstValue(f.home_score, f.score?.home, f.scores?.home, f.goals?.home);
  const away = firstValue(f.away_score, f.score?.away, f.scores?.away, f.goals?.away);
  return home === undefined || away === undefined ? "–" : home + "–" + away;
}

function kickoff(f: Fixture | null) {
  if (!f) return null;
  const value = firstValue(f.kickoff_at, f.start_time, f.starting_at, f.date, f.timestamp, f.time?.starting_at, f.fixture_date);
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function irelandDate(value: Date | null, withTime = true) {
  if (!value) return "Date and time to be confirmed";
  return new Intl.DateTimeFormat("en-IE", {
    timeZone: "Europe/Dublin",
    weekday: "short", day: "numeric", month: "short",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {})
  }).format(value) + (withTime ? " (Ireland time)" : "");
}

function playerAppearance(fixture: Fixture | null, pageStatus: Record<string, any> | null) {
  return fixture?.player_status ?? pageStatus?.latest_match ?? pageStatus?.last_match ?? null;
}

function isPlayed(status: any) {
  if (!status) return null;
  if (typeof status.played === "boolean") return status.played;
  const type = String(status.type ?? status.status ?? "").toLowerCase();
  if (/started|subbed|played|appearance/.test(type)) return true;
  if (/unused|not.?in.?squad|did.?not.?play/.test(type)) return false;
  return null;
}

function scorelineLabel(f: Fixture | null) {
  return f ? score(f) : "—";
}

async function getPlayerData(): Promise<PageData | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.from("troy_player_page").select("*").eq("id", 1).maybeSingle();
  if (error) {
    console.error("Troy page data query failed:", error.message);
    return null;
  }
  return data as PageData | null;
}

function Caricature({ happy }: { happy: boolean }) {
  return (
    <div className={"avatar " + (happy ? "avatar-happy" : "avatar-serious")} aria-hidden="true">
      <svg viewBox="0 0 240 230" role="img">
        <path d="M20 230c8-47 34-69 74-77h52c40 8 66 30 74 77" fill="#15945c"/>
        <path d="M88 158l32 28 32-28-12-16h-40z" fill="#e9b18e"/>
        <path d="M76 67c2-37 24-57 48-57s49 19 50 57l-7 79c-7 24-24 35-43 35s-37-12-44-35z" fill="#e9b18e"/>
        <path d="M72 87c-9-44 6-76 43-82 38-6 63 17 63 53-15-7-26-18-33-31-12 20-39 30-70 27z" fill="#342820"/>
        <path d="M82 80c11-6 22-6 32-1M136 79c10-5 22-4 31 2" fill="none" stroke="#342820" strokeWidth="5" strokeLinecap="round"/>
        <ellipse cx="101" cy="91" rx="4" ry="5" fill="#252525"/><ellipse cx="148" cy="91" rx="4" ry="5" fill="#252525"/>
        <path d="M123 92l-6 25 12 2" fill="none" stroke="#bc8064" strokeWidth="4" strokeLinecap="round"/>
        {happy
          ? <path d="M99 128q24 27 48 0" fill="none" stroke="#7c3c32" strokeWidth="5" strokeLinecap="round"/>
          : <path d="M101 137q22-15 45 0" fill="none" stroke="#7c3c32" strokeWidth="5" strokeLinecap="round"/>}
        <path d="M81 167l39 28 39-28 28 10 38 53H16l38-53z" fill="#15945c"/>
        <path d="M105 168l15 20 15-20" fill="none" stroke="#f8f8f4" strokeWidth="9"/>
        <path d="M116 188h8v31h-8z" fill="#fff"/>
        <path d="M116 188h-10v31h10z" fill="#169b62"/>
        <path d="M124 188h10v31h-10z" fill="#ff883e"/>
        <circle cx="120" cy="205" r="15" fill="none" stroke="#fff" strokeWidth="2"/>
      </svg>
    </div>
  );
}

function FixtureCard({ fixture, label }: { fixture: Fixture; label: string }) {
  const date = kickoff(fixture);
  return (
    <article className="fixture-card">
      <div className="eyebrow">{label}</div>
      <div className="match-teams">
        <strong>{teamName(fixture, "home")}</strong>
        <span>{scorelineLabel(fixture)}</span>
        <strong>{teamName(fixture, "away")}</strong>
      </div>
      <div className="fixture-meta">{irelandDate(date)}</div>
      {fixture?.league?.name || fixture?.competition_name ? <div className="competition">{fixture.league?.name ?? fixture.competition_name}</div> : null}
    </article>
  );
}

export default async function HomePage() {
  const data = await getPlayerData();
  const last = data?.last_fixture ?? null;
  const status = playerAppearance(last, data?.player_status ?? null);
  const played = isPlayed(status);
  const next = Array.isArray(data?.next_fixtures) ? data!.next_fixtures!.find(f => f && !/finished|cancel|postponed/.test(String(f.status ?? ""))) ?? null : null;
  const nextIdValue = next ? Number(next.id ?? next.event_id) : NaN;
  const nextId = Number.isSafeInteger(nextIdValue) && nextIdValue > 0 ? nextIdValue : null;
  const appearance = status ?? {};
  const goals = firstValue(appearance.goals, appearance.goals_scored, appearance.statistics?.goals);
  const assists = firstValue(appearance.assists, appearance.assists_made, appearance.statistics?.assists);
  const minutes = firstValue(appearance.minutes, appearance.minutes_played, appearance.played_minutes);
  const started = appearance.started === true || /started/.test(String(appearance.type ?? ""));
  const stateText = played === true ? "YES" : played === false ? "NO" : "WAITING";
  const date = kickoff(last);
  const updated = data?.updated_at ? new Date(data.updated_at) : null;

  return (
    <main className="site">
      <header className="site-header">
        <div className="flag" aria-label="Irish tricolour"><span/><span/><span/></div>
        <div className="brand">DID TROY PLAY?</div>
        <div className="header-caption">TROY PARROTT · MATCH TRACKER</div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">THE LATEST ON TROY PARROTT</p>
          <h1>{last && played !== null ? stateText : "WAITING"}</h1>
          <p className="hero-subtitle">
            {last && played === true ? "Troy featured in his latest match." :
             last && played === false ? "Troy did not feature in his latest match." :
             "Match information will appear once the player feed is connected."}
          </p>
          <p className="updated">{updated && !Number.isNaN(updated.getTime()) ? "Last data update: " + irelandDate(updated) : "Awaiting first data update"}</p>
        </div>
        <Caricature happy={played === true}/>
      </section>

      <div className="content">
        {last ? (
          <section className="panel">
            <div className="section-heading">LATEST COMPLETED MATCH</div>
            <FixtureCard fixture={last} label="LATEST RESULT"/>
            <div className="stats-grid">
              <div><span>STARTED</span><strong>{status ? (started ? "Yes" : "No") : "—"}</strong></div>
              <div><span>MINUTES</span><strong>{minutes ?? "—"}</strong></div>
              <div><span>GOALS</span><strong>{goals ?? "—"}</strong></div>
              <div><span>ASSISTS</span><strong>{assists ?? "—"}</strong></div>
            </div>
          </section>
        ) : (
          <section className="panel empty-panel">
            <div className="section-heading">LATEST COMPLETED MATCH</div>
            <p>Waiting for Troy's first match-data sync. This section will show his result, appearance, minutes, goals and assists.</p>
          </section>
        )}

        <section className="panel">
          <div className="section-heading">NEXT MATCH</div>
          {next ? (
            <>
              <FixtureCard fixture={next} label="UPCOMING FIXTURE"/>
              <SelectionStatus fixtureId={nextId}/>
            </>
          ) : (
            <p className="muted">No upcoming fixture is available in the data feed yet.</p>
          )}
        </section>

        <section className="panel">
          <div className="section-heading">PLAYER PROFILE</div>
          <div className="profile">
            <div><span>PLAYER</span><strong>Troy Daniel Parrott</strong></div>
            <div><span>CLUB</span><strong>{data?.team_name || "Real Betis"}</strong></div>
            <div><span>NATIONAL TEAM</span><strong>Republic of Ireland</strong></div>
            <div><span>POSITION</span><strong>Forward</strong></div>
            <div><span>DATE OF BIRTH</span><strong>4 February 2002</strong></div>
          </div>
        </section>

        <footer>
          <span>Did Troy Play?</span>
          <span>Times shown in Ireland time · Europe/Dublin</span>
        </footer>
      </div>
    </main>
  );
}