"use client";

import { useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "../lib/supabase-browser";

type LineupState = {
  status?: string;
  phase?: string;
  label?: string;
  pillLabel?: string;
  reason?: string;
  lineup_checked_at?: string;
  lineup_fixture_id?: number;
  fixture_kickoff?: string;
  [key: string]: unknown;
};

function readableStatus(data: LineupState | null): { title: string; detail: string; tone: string } {
  if (!data) return { title: "Team sheet not confirmed", detail: "We'll update this when the official line-up is available.", tone: "pending" };
  const raw = String(data.pillLabel ?? data.label ?? data.status ?? "").toLowerCase();
  if (/start|starting|selected|xi/.test(raw)) return { title: "Starting", detail: "Troy is named in the starting XI.", tone: "yes" };
  if (/substitute|bench/.test(raw)) return { title: "On the bench", detail: "Troy is listed among the substitutes.", tone: "bench" };
  if (/not in squad|not selected|absent/.test(raw)) return { title: "Not in the squad", detail: "Troy is not listed in the match-day squad.", tone: "no" };
  return {
    title: data.label ?? data.pillLabel ?? "Team sheet not confirmed",
    detail: data.reason ? String(data.reason) : "Waiting for confirmed team-sheet information.",
    tone: data.tone === "yes" ? "yes" : "pending"
  };
}

export default function SelectionStatus({ fixtureId }: { fixtureId: number | null }) {
  const [data, setData] = useState<LineupState | null>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let active = true;

    const load = async () => {
      const { data: row, error } = await supabase
        .from("troy_player_lineup_status")
        .select("status")
        .eq("id", 1)
        .maybeSingle();
      if (!active || error) return;
      const next = row?.status && typeof row.status === "object" ? row.status as LineupState : null;
      if (!fixtureId || !next?.lineup_fixture_id || Number(next.lineup_fixture_id) === fixtureId) setData(next);
    };

    void load();
    const channel = supabase.channel("troy-lineup-status")
      .on("postgres_changes", { event: "*", schema: "public", table: "troy_player_lineup_status" }, () => { void load(); })
      .subscribe();
    const timer = window.setInterval(() => { void load(); }, 30000);

    return () => {
      active = false;
      window.clearInterval(timer);
      void supabase.removeChannel(channel);
    };
  }, [fixtureId]);

  const status = readableStatus(data);
  return (
    <div className="selection-card">
      <div className="selection-copy">
        <span className="eyebrow">NEXT MATCH TEAM SHEET</span>
        <strong>{status.title}</strong>
        <span>{status.detail}</span>
      </div>
      <span className={"status-pill " + status.tone}>{status.title}</span>
    </div>
  );
}