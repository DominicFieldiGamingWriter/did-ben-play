"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "../lib/supabase-browser";
import { isSelectionForFixtureInstance } from "../lib/fixture-lifecycle";
import { extractConfirmedStartingXI } from "../lib/confirmed-starting-xi";
import styles from "./mockup/mockup.module.css";
import { useLanguage } from "./language";

type SelectionStatus = {
  status?: string;
  type?: string;
  phase?: string;
  tone?: string;
  label?: string;
  pillLabel?: string;
  reason?: string;
  lineup_fixture_id?: number;
  fixture_kickoff?: string;
  lineup_checked_at?: string;
  lineup_data?: any;
};

type Props = {
  fixtureId: number | null;
  kickoff: string | null;
  initialStatus: SelectionStatus | null;
  selectionWindowActive: boolean;
  fixture: any;
  playerId: number;
  playerName: string;
};

const FALLBACK_STATUS: SelectionStatus = {
  status: "likely_available",
  type: "likely_available",
  phase: "availability",
  tone: "positive",
  label: "Troy is likely available",
  pillLabel: "Troy is likely available",
  reason: "Troy is not currently listed as injured, doubtful or suspended."
};

const PENDING_STATUS: SelectionStatus = {
  status: "lineup_pending",
  type: "lineup_pending",
  phase: "team_news",
  tone: "warning",
  label: "Waiting for official team sheet",
  pillLabel: "Awaiting lineup",
  reason: "The official lineup feed has not confirmed the team sheet yet. This status updates automatically when new information is received."
};

const DEFINITIVE_STATUSES = new Set([
  "confirmed_start",
  "confirmed_bench",
  "confirmed_not_in_squad",
  "fixture_cancelled",
  "fixture_postponed"
]);
const TERMINAL_FIXTURE_STATUSES = new Set(["fixture_cancelled", "fixture_postponed"]);
function isTerminalFixtureStatus(status: SelectionStatus | null) {
  return Boolean(status && TERMINAL_FIXTURE_STATUSES.has(String(status.status ?? status.type ?? "")));
}

function isDefinitiveForFixture(status: SelectionStatus | null, fixtureId: number, kickoff: string) {
  return Boolean(
    status &&
    DEFINITIVE_STATUSES.has(String(status.status ?? status.type ?? "")) &&
    isSelectionForFixtureInstance(status, fixtureId, kickoff)
  );
}

function normaliseTrackedName(value: string): string {
  return value.normalize("NFD")
    .replace(/[\\u0300-\\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\\s+/g, " ")
    .trim();
}

export default function SelectionStatusCard({
  fixtureId,
  kickoff,
  initialStatus,
  selectionWindowActive,
  fixture,
  playerId,
  playerName
}: Props) {
  const { t, language } = useLanguage();
  // A saved team-sheet status may belong to the live/previous fixture.
  // Never use it to initialise this card unless both fixture ID and kickoff match.
  const initialStatusMatchesFixture = fixtureId !== null && kickoff !== null &&
    isSelectionForFixtureInstance(initialStatus, fixtureId, kickoff);
  const [status, setStatus] = useState<SelectionStatus>(
    initialStatusMatchesFixture
      ? initialStatus ?? FALLBACK_STATUS
      : selectionWindowActive
        ? PENDING_STATUS
        : FALLBACK_STATUS
  );
  const statusRef = useRef(status);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    if (
      fixtureId === null ||
      kickoff === null ||
      !Number.isFinite(Date.parse(kickoff))
    ) return;

    const activeFixtureId = fixtureId;
    const activeKickoff = kickoff;
    let disposed = false;
    let startTimer: number | undefined;
    let endTimer: number | undefined;
    let pollTimer: number | undefined;
    let channel: RealtimeChannel | null = null;

    const supabase = getSupabaseBrowserClient();

    function setPending(reason?: string) {
      setStatus(current =>
        isDefinitiveForFixture(current, activeFixtureId, activeKickoff)
          ? current
          : { ...PENDING_STATUS, reason: reason ?? PENDING_STATUS.reason }
      );
    }

    function applyStatus(value: unknown) {
      const nextStatus =
        value && typeof value === "object" && !Array.isArray(value)
          ? value as SelectionStatus
          : null;

      if (!nextStatus || !isSelectionForFixtureInstance(nextStatus, activeFixtureId, activeKickoff)) {
        setPending();
        return;
      }

      setStatus(current => {
        if (isTerminalFixtureStatus(nextStatus)) return nextStatus;

        if (isDefinitiveForFixture(current, activeFixtureId, activeKickoff)) {
          if (!isDefinitiveForFixture(nextStatus, activeFixtureId, activeKickoff)) return current;
          return {
            ...current,
            ...nextStatus,
            lineup_data: nextStatus.lineup_data ?? current.lineup_data
          };
        }

        return nextStatus;
      });
    }

    async function loadLatestStatus() {
      if (disposed) return;

      try {
        const response = await fetch(
          `/api/lineup-status?event_id=${activeFixtureId}`,
          { cache: "no-store" }
        );
        if (!response.ok) throw new Error(`Lineup status request returned HTTP ${response.status}`);
        const payload = await response.json();
        if (disposed) return;
        applyStatus(payload?.status);
        return;
      } catch (error) {
        if (disposed) return;
        console.warn("Could not load full fixture lineup status:", error);
      }

      if (!supabase) {
        setPending(t("latestTeamSheetUnavailable"));
        return;
      }

      const { data, error } = await supabase
        .from("troy_player_lineup_status")
        .select("status")
        .eq("id", 1)
        .maybeSingle();

      if (disposed) return;

      if (error) {
        setPending(t("latestStatusUnavailable"));
        return;
      }

      applyStatus(data?.status);
    }

    function onVisibilityChange() {
      if (!document.hidden) void loadLatestStatus();
    }

    function stopSubscription() {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (pollTimer !== undefined) {
        window.clearInterval(pollTimer);
        pollTimer = undefined;
      }
      if (channel && supabase) {
        const currentChannel = channel;
        channel = null;
        void supabase.removeChannel(currentChannel);
      }
    }

    function startSubscription() {
      if (disposed || channel || pollTimer !== undefined) return;

      const minutesUntilKickoff = (Date.parse(activeKickoff) - Date.now()) / 60000;
      if (minutesUntilKickoff > 65 || minutesUntilKickoff < -120) return;

      const currentStatus = statusRef.current;
      const alreadyHasFullSheet = Boolean(
        isDefinitiveForFixture(currentStatus, activeFixtureId, activeKickoff) &&
        currentStatus?.lineup_data
      );
      if (alreadyHasFullSheet) return;

      setPending(
        minutesUntilKickoff < 0
          ? t("kickoffLineupPending")
          : t("providerLineupPending", PENDING_STATUS.reason)
      );

      void loadLatestStatus();
      pollTimer = window.setInterval(() => {
        if (!document.hidden) void loadLatestStatus();
      }, 30_000);

      if (supabase) {
        channel = supabase
          .channel(`lineup-status-${activeFixtureId}`)
          .on(
            "postgres_changes",
            {
              event: "UPDATE",
              schema: "public",
              table: "troy_player_lineup_status",
              filter: "id=eq.1"
            },
            () => {
              void loadLatestStatus();
            }
          )
          .subscribe((subscriptionStatus, error) => {
            if (disposed) return;

            if (subscriptionStatus === "SUBSCRIBED") {
              void loadLatestStatus();
            } else if (
              subscriptionStatus === "CHANNEL_ERROR" ||
              subscriptionStatus === "TIMED_OUT"
            ) {
              if (error) console.error("Lineup Realtime subscription failed:", error.message);
            }
          });
      }

      document.addEventListener("visibilitychange", onVisibilityChange);

      const millisecondsUntilWindowEnds =
        Date.parse(activeKickoff) + 120 * 60_000 - Date.now();

      endTimer = window.setTimeout(
        stopSubscription,
        Math.max(0, millisecondsUntilWindowEnds)
      );
    }

    function scheduleSubscriptionStart() {
      if (disposed) return;

      const millisecondsUntilWindowStarts =
        Date.parse(activeKickoff) - Date.now() - 65 * 60_000;

      if (millisecondsUntilWindowStarts > 0) {
        startTimer = window.setTimeout(
          scheduleSubscriptionStart,
          Math.min(millisecondsUntilWindowStarts, 2_147_483_647)
        );
        return;
      }

      startSubscription();
    }

    scheduleSubscriptionStart();

    return () => {
      disposed = true;
      if (startTimer !== undefined) window.clearTimeout(startTimer);
      if (endTimer !== undefined) window.clearTimeout(endTimer);
      stopSubscription();
    };
  }, [fixtureId, kickoff, language]);

  const showTeamSheet = status.phase === "team_news" || selectionWindowActive;
  const statusType = String(status.status ?? status.type ?? "");
  const label = statusType === "likely_available"
    ? t("likelyAvailable")
    : statusType === "definitely_out"
      ? t("likelyUnavailable")
      : statusType === "lineup_pending"
        ? t("waitingForTeamSheet")
        : status.label ?? t("lineupNotConfirmed");
  const tone = status.tone ?? "warning";
  const availabilityReason = statusType === "likely_available"
    ? t("noCurrentInjury")
    : statusType === "definitely_out"
      ? t("currentInjury")
      : status.reason ?? FALLBACK_STATUS.reason;
  const definitelyOut = status.phase === "availability" &&
    status.status === "definitely_out" &&
    ["injured", "suspended"].includes(String(status.type ?? "").trim().toLowerCase());
  const statusIsForFixture = fixtureId !== null && kickoff !== null &&
    isSelectionForFixtureInstance(status, fixtureId, kickoff);
  const confirmedXI = statusIsForFixture
    ? extractConfirmedStartingXI(status.lineup_data, fixture, playerId, playerName)
    : null;

  if (confirmedXI) {
    return (
      <div className={styles.lineupBlock}>
        <div className={styles.sectionTop}>
          <div>
            <h3>{t("startingXI")}</h3>
          </div>
        </div>
        <div className={styles.trackedPlayerRow}>
          <Image
            className={styles.livePlayerMood}
            src={confirmedXI.playerRole === "starting" ? "/troy-happy.webp" : "/troy-serious.webp"}
            alt={confirmedXI.playerRole === "starting" ? "Happy Troy Parrott" : "Disappointed Troy Parrott"}
            width={42}
            height={42}
          />
          <span className={confirmedXI.playerRole === "starting" ? styles.startingStatusYes : styles.startingStatusNo}>
            {confirmedXI.playerRole === "starting"
              ? t("benNamedStarting")
              : confirmedXI.playerRole === "substitute"
                ? t("benNamedSubstitutes")
                : t("benNotNamedConfirmedSquad")}
          </span>
        </div>
        <p className={styles.xiNames}>
          {confirmedXI.startingXI.map(player => player.name).join(", ")}
        </p>
      </div>
    );
  }

  if (!showTeamSheet) {
    return (
      <div className={styles.lineupBlock}>
        <div className={styles.trackedPlayerRow}>
          {definitelyOut ? (
            <Image
              className={styles.livePlayerMood}
              src="/troy-serious.webp"
              alt={t("definitelyUnavailable")}
              width={42}
              height={42}
            />
          ) : null}
          <div className={styles.availabilityStatusCopy}>
            <h3 className={tone === "positive" ? styles.availabilityGreen : tone === "negative" ? styles.availabilityRed : styles.availabilityAmber}>{label}</h3>
            <p>{availabilityReason}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.lineupBlock}>
      <div className={styles.sectionTop}>
        <div>
          <h3>{t("waitingForTeamSheet")}</h3>
        </div>
        <span className={styles.countBadge}>{t("awaitingLineup")}</span>
      </div>
      <p className={styles.sectionIntro}>
        {["confirmed_start", "confirmed_bench", "confirmed_not_in_squad"].includes(statusType) && !confirmedXI
          ? language === "es-cl"
            ? "Los datos de la alineación están incompletos o desactualizados. Esperando la nómina oficial."
            : "Lineup data is incomplete or stale. Waiting for the official team sheet."
          : status.reason ?? t("providerLineupPending")}
      </p>
    </div>
  );

}
