"use client";

import { useState } from "react";
import Image from "next/image";
import styles from "./mockup.module.css";

type Phase = "before" | "started" | "during" | "finished";
type PlayerStatus = "started" | "subbed" | "sentOff";

const phases: { id: Phase; label: string }[] = [
  { id: "before", label: "Before kick-off" },
  { id: "started", label: "Match starts" },
  { id: "during", label: "During the match" },
  { id: "finished", label: "Full time" }
];

function Odds({ compact = false }: { compact?: boolean }) {
  return (
    <div className={styles.oddsGrid}>
      <div className={styles.odd}>
        <span>HOME</span>
        <strong>2.10</strong>
      </div>
      <div className={styles.odd}>
        <span>DRAW</span>
        <strong>3.25</strong>
      </div>
      <div className={styles.odd}>
        <span>AWAY</span>
        <strong>3.40</strong>
      </div>
      {!compact && <p className={styles.oddsNote}>Illustrative decimal odds · Example only</p>}
    </div>
  );
}

function Team({ name, code, align = "left" }: { name: string; code: string; align?: "left" | "right" }) {
  return (
    <div className={align === "right" ? styles.teamRight : styles.team}>
      <div className={styles.teamCrest}>{code}</div>
      <strong>{name}</strong>
    </div>
  );
}

function FixtureHeader({ live = false, finished = false }: { live?: boolean; finished?: boolean }) {
  return (
    <div className={styles.fixtureHeader}>
      <div>
        <div className={styles.kicker}>{live ? "LIVE MATCH" : finished ? "MOST RECENT MATCH" : "NEXT MATCH"}</div>
        <div className={styles.fixtureMeta}>
          {live ? "SATURDAY · 72 MINUTES" : finished ? "SATURDAY · FULL TIME" : "SATURDAY · 20:00"}
        </div>
      </div>
      <span className={live ? styles.liveBadge : finished ? styles.finishedBadge : styles.upcomingBadge}>
        {live ? "LIVE" : finished ? "COMPLETED" : "UPCOMING"}
      </span>
    </div>
  );
}

export default function LifecyclePreview() {
  const [phase, setPhase] = useState<Phase>("before");
  const [playerStatus, setPlayerStatus] = useState<PlayerStatus>("started");
  const [feedDelayed, setFeedDelayed] = useState(false);

  const statusLabel = playerStatus === "sentOff"
    ? "SENT OFF"
    : playerStatus === "subbed"
      ? "SUBSTITUTED OFF"
      : "STARTED";

  const statusClass = playerStatus === "sentOff"
    ? styles.statusRed
    : playerStatus === "subbed"
      ? styles.statusAmber
      : styles.statusGreen;

  return (
    <main className={styles.root + " " + styles.ben}>
      <div className={styles.shell}>
        <header className={styles.siteHeader}>
          <div className={styles.brandBlock}>
            <div className={styles.brandEyebrow}>FOOTBALL PLAYER TRACKER</div>
            <h1 className={styles.brandTitle}>DID <span>{player.toUpperCase()}</span> PLAY?</h1>
            <p className={styles.brandSub}>A proposed match-centre experience</p>
          </div>
          <Image className={styles.playerImage} src="/ben-happy.png" alt="Ben" width={126} height={126} priority />
        </header>

        <div className={styles.previewNotice}>
          <span className={styles.noticeDot} />
          <div>
            <strong>INTERACTIVE MOCK-UP</strong>
            <span>Demo fixtures, scores and odds · This preview does not change live match data</span>
          </div>
          <a href="/" className={styles.backLink}>Back to live site ↗</a>
        </div>

        <section className={styles.stageSection} aria-label="Match lifecycle stages">
          <div className={styles.stageHeading}>
            <div>
              <div className={styles.kicker}>EXPLORE THE MATCH LIFECYCLE</div>
              <h2>See how the page changes</h2>
            </div>
            <span className={styles.stageCount}>01 — 04</span>
          </div>
          <div className={styles.stageTabs} role="tablist" aria-label="Choose match stage">
            {phases.map((item, index) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={phase === item.id}
                className={phase === item.id ? styles.stageActive : styles.stageButton}
                onClick={() => setPhase(item.id)}
              >
                <span className={styles.tabNumber}>0{index + 1}</span>
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {phase === "before" && (
          <section className={styles.contentGrid}>
            <div className={styles.primaryColumn}>
              <article className={styles.panel}>
                <FixtureHeader />
                <div className={styles.teamsRow}>
                  <Team name="Ben's club" code="CLB" />
                  <div className={styles.versus}>VS</div>
                  <Team name="Opposition FC" code="OPP" align="right" />
                </div>
                <div className={styles.matchDate}>League fixture · 20:00 kick-off</div>
                <div className={styles.panelDivider} />
                <div className={styles.lineupTop}>
                  <div>
                    <div className={styles.kicker}>TEAM LINE-UP</div>
                    <h3>Starting XI confirmed</h3>
                  </div>
                  <span className={styles.confirmedBadge}>CONFIRMED</span>
                </div>
                <div className={styles.playerLine}>
                  <div className={styles.playerInitial}>B</div>
                  <div className={styles.playerInfo}>
                    <strong>Ben</strong>
                    <span>Named in the starting XI</span>
                  </div>
                  <span className={styles.statusGreen}>STARTING XI</span>
                </div>
                <div className={styles.squadHint}>
                  <span>GK</span><span>DEF</span><span>DEF</span><span>DEF</span><span>DEF</span><span>MID</span><span>MID</span><span>MID</span><span>FWD</span><span>FWD</span><span>FWD</span>
                </div>
                <div className={styles.panelDivider} />
                <div className={styles.lineupTop}>
                  <div>
                    <div className={styles.kicker}>MATCH ODDS</div>
                    <h3>1X2 market</h3>
                  </div>
                  <span className={styles.marketTag}>SAME FIXTURE</span>
                </div>
                <Odds />
              </article>
            </div>
            <aside className={styles.sideColumn}>
              <div className={styles.sideCard}>
                <div className={styles.kicker}>WHAT THIS STATE MEANS</div>
                <h3>One match. One card.</h3>
                <p>The next scheduled fixture appears once. Confirmed team news and odds are tied to that fixture, not to a general team record.</p>
                <ul className={styles.checkList}>
                  <li>One upcoming match card</li>
                  <li>Confirmed XI displayed</li>
                  <li>Odds match the upcoming fixture</li>
                </ul>
              </div>
              <div className={styles.sideCardMuted}>
                <div className={styles.kicker}>NEXT IN THE JOURNEY</div>
                <strong>Kick-off detected</strong>
                <p>The fixture moves out of the upcoming slot and into the live match area.</p>
              </div>
            </aside>
          </section>
        )}

        {phase === "started" && (
          <section className={styles.contentGrid}>
            <div className={styles.primaryColumn}>
              <article className={styles.livePanel}>
                <FixtureHeader live />
                <div className={styles.liveScoreRow}>
                  <Team name="Ben's club" code="CLB" />
                  <div className={styles.scoreBlock}><strong>1 – 0</strong><span>56' · SECOND HALF</span></div>
                  <Team name="Opposition FC" code="OPP" align="right" />
                </div>
                <div className={styles.livePlayerRow}>
                  <div>
                    <div className={styles.kicker}>PLAYER STATUS</div>
                    <strong>Ben is in the starting XI</strong>
                    <span>Starting appearance confirmed</span>
                  </div>
                  <span className={styles.statusGreen}>STARTED</span>
                </div>
                <div className={styles.eventList}>
                  <div className={styles.eventRow}><span>56'</span><strong>Goal · Club</strong><b>1–0</b></div>
                  <div className={styles.eventRow}><span>Half-time</span><strong>Match resumed</strong><b>—</b></div>
                </div>
                <p className={styles.liveFootnote}>Live score, incidents and player status refresh independently. A temporary feed failure does not erase confirmed lineup evidence.</p>
              </article>
              <article className={styles.panel}>
                <FixtureHeader />
                <div className={styles.teamsRow}>
                  <Team name="Ben's club" code="CLB" />
                  <div className={styles.versus}>VS</div>
                  <Team name="Future FC" code="FUT" align="right" />
                </div>
                <div className={styles.matchDate}>Following scheduled fixture · illustrative</div>
                <div className={styles.panelDivider} />
                <div className={styles.lineupTop}><div><div className={styles.kicker}>NEXT MATCH ODDS</div><h3>Odds move to the next fixture</h3></div><span className={styles.marketTag}>NEXT FIXTURE</span></div>
                <Odds compact />
              </article>
            </div>
            <aside className={styles.sideColumn}>
              <div className={styles.sideCard}>
                <div className={styles.kicker}>LIFECYCLE CHANGE</div>
                <h3>The live match is no longer upcoming.</h3>
                <p>The current fixture is removed from the next-match slot as soon as the match is recognised as live.</p>
                <ul className={styles.checkList}>
                  <li>Live box appears</li>
                  <li>Player status says STARTED</li>
                  <li>Current score and events update</li>
                  <li>Next fixture owns the odds</li>
                </ul>
              </div>
            </aside>
          </section>
        )}

        {phase === "during" && (
          <section className={styles.contentGrid}>
            <div className={styles.primaryColumn}>
              <article className={styles.livePanel}>
                <FixtureHeader live />
                <div className={styles.liveScoreRow}>
                  <Team name="Ben's club" code="CLB" />
                  <div className={styles.scoreBlock}><strong>1 – 1</strong><span>72' · SECOND HALF</span></div>
                  <Team name="Opposition FC" code="OPP" align="right" />
                </div>
                <div className={styles.livePlayerRow}>
                  <div>
                    <div className={styles.kicker}>PLAYER STATUS · INTERACTIVE</div>
                    <strong>Ben</strong>
                    <span>{feedDelayed ? "Feed temporarily unavailable · retaining last confirmed status" : "Status changes as match events arrive"}</span>
                  </div>
                  <span className={statusClass}>{statusLabel}</span>
                </div>
                <div className={styles.statusControls} aria-label="Simulate match events">
                  <button type="button" className={playerStatus === "started" ? styles.controlSelected : styles.controlButton} onClick={() => setPlayerStatus("started")}>In starting XI</button>
                  <button type="button" className={playerStatus === "subbed" ? styles.controlSelected : styles.controlButton} onClick={() => setPlayerStatus("subbed")}>Substituted off</button>
                  <button type="button" className={playerStatus === "sentOff" ? styles.controlSelected : styles.controlButton} onClick={() => setPlayerStatus("sentOff")}>Red card</button>
                  <button type="button" className={feedDelayed ? styles.controlSelected : styles.controlButton} onClick={() => setFeedDelayed(!feedDelayed)}>{feedDelayed ? "Resume feed" : "Simulate feed delay"}</button>
                </div>
                <div className={styles.eventList}>
                  <div className={styles.eventRow}><span>56'</span><strong>Goal · Club</strong><b>1–0</b></div>
                  <div className={styles.eventRow}><span>68'</span><strong>Goal · Opposition</strong><b>1–1</b></div>
                  {playerStatus === "subbed" && <div className={styles.eventRow}><span>72'</span><strong>Ben substituted off</strong><b>OFF</b></div>}
                  {playerStatus === "sentOff" && <div className={styles.eventRow}><span>70'</span><strong>Ben shown a red card</strong><b>RED</b></div>}
                </div>
                <p className={styles.liveFootnote}>Try the status controls. Red-card evidence takes priority over the starting status. Turn on feed delay to see how the last confirmed status is retained.</p>
              </article>
              <article className={styles.panelSmall}>
                <div className={styles.kicker}>NEXT FIXTURE</div>
                <div className={styles.compactFixture}><strong>Future FC</strong><span>Upcoming · odds remain attached to this fixture</span><b>1.95&nbsp;&nbsp; 3.30&nbsp;&nbsp; 3.80</b></div>
              </article>
            </div>
            <aside className={styles.sideColumn}>
              <div className={styles.sideCard}>
                <div className={styles.kicker}>STATUS PRIORITY</div>
                <h3>Use the strongest evidence</h3>
                <ul className={styles.priorityList}>
                  <li><span>01</span><div><strong>Sent off</strong><small>Overrides the starting status</small></div></li>
                  <li><span>02</span><div><strong>Substituted on/off</strong><small>Updates the player's appearance</small></div></li>
                  <li><span>03</span><div><strong>Confirmed starting XI</strong><small>Retained when feeds temporarily fail</small></div></li>
                </ul>
              </div>
            </aside>
          </section>
        )}

        {phase === "finished" && (
          <section className={styles.contentGrid}>
            <div className={styles.primaryColumn}>
              <article className={styles.panel}>
                <FixtureHeader finished />
                <div className={styles.teamsRow}>
                  <Team name="Ben's club" code="CLB" />
                  <div className={styles.finalScore}>2 – 1</div>
                  <Team name="Opposition FC" code="OPP" align="right" />
                </div>
                <div className={styles.matchDate}>Final score · Result confirmed</div>
                <div className={styles.panelDivider} />
                <div className={styles.lineupTop}><div><div className={styles.kicker}>PLAYER APPEARANCE</div><h3>Ben · Match summary</h3></div><span className={styles.confirmedBadge}>RECONCILED</span></div>
                <div className={styles.appearanceGrid}>
                  <div><span>STARTED</span><strong>Yes</strong></div>
                  <div><span>MINUTES</span><strong>72</strong></div>
                  <div><span>SUBBED OFF</span><strong>72'</strong></div>
                </div>
                <div className={styles.appearanceNote}>Final score and player appearance are confirmed against the completed fixture.</div>
              </article>
              <article className={styles.panel}>
                <FixtureHeader />
                <div className={styles.teamsRow}>
                  <Team name="Ben's club" code="CLB" />
                  <div className={styles.versus}>VS</div>
                  <Team name="Future FC" code="FUT" align="right" />
                </div>
                <div className={styles.matchDate}>Next scheduled fixture · upcoming match promoted</div>
                <div className={styles.panelDivider} />
                <div className={styles.lineupTop}><div><div className={styles.kicker}>NEXT MATCH ODDS</div><h3>Correct fixture, correct odds</h3></div><span className={styles.marketTag}>NEXT FIXTURE</span></div>
                <Odds compact />
              </article>
            </div>
            <aside className={styles.sideColumn}>
              <div className={styles.sideCard}>
                <div className={styles.kicker}>AFTER FULL TIME</div>
                <h3>The live card is gone.</h3>
                <p>The completed match now sits in Most Recent Match. The following scheduled fixture becomes the next-match card.</p>
                <ul className={styles.checkList}>
                  <li>Live box removed</li>
                  <li>Final score reconciled</li>
                  <li>Player appearance confirmed</li>
                  <li>Next match promoted</li>
                </ul>
              </div>
              <div className={styles.sideCardMuted}>
                <div className={styles.kicker}>IMPORTANT SAFEGUARD</div>
                <strong>Never close on FT alone</strong>
                <p>The live monitor remains active until the exact fixture and player appearance have been reconciled successfully.</p>
              </div>
            </aside>
          </section>
        )}

        <footer className={styles.footer}>
          <span>DESIGN PREVIEW · NOT LIVE MATCH DATA</span>
          <span>Illustrative scores, opponents and odds are used throughout.</span>
        </footer>
      </div>
    </main>
  );
}
