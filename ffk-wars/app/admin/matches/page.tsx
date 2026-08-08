"use client";
import { useEffect, useState } from "react";
import { AdminNav } from "@/components/AdminNav";
import { createClient } from "@/lib/supabase/client";
import { Match, Tournament } from "@/lib/types";

export default function MatchesAdmin() {
  const supabase = createClient();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [tournamentId, setTournamentId] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [matchNumber, setMatchNumber] = useState(1);
  const [map, setMap] = useState("");

  useEffect(() => {
    supabase.from("tournaments").select("*").order("created_at", { ascending: false }).then(({ data }) => {
      setTournaments((data as Tournament[]) ?? []);
      if (data && data.length > 0) setTournamentId(data[0].id);
    });
  }, []);

  async function load(tid: string) {
    const { data } = await supabase.from("matches").select("*").eq("tournament_id", tid).order("match_number");
    setMatches((data as Match[]) ?? []);
  }
  useEffect(() => { if (tournamentId) load(tournamentId); }, [tournamentId]);

  async function addMatch() {
    if (!tournamentId) return;
    await supabase.from("matches").insert({ tournament_id: tournamentId, match_number: matchNumber, map, status: "upcoming" });
    setMatchNumber(matchNumber + 1); setMap("");
    load(tournamentId);
  }

  async function setStatus(id: string, status: string) {
    const patch: any = { status };
    if (status === "live") patch.start_time = new Date().toISOString();
    if (status === "completed") patch.end_time = new Date().toISOString();
    await supabase.from("matches").update(patch).eq("id", id);
    if (status === "live") {
      const m = matches.find((x) => x.id === id);
      if (m) await supabase.from("tournaments").update({ current_match: m.match_number }).eq("id", tournamentId);
    }
    load(tournamentId);
  }

  async function remove(id: string) {
    if (!confirm("Delete this match and its results?")) return;
    await supabase.from("matches").delete().eq("id", id);
    load(tournamentId);
  }

  return (
    <div className="min-h-screen">
      <AdminNav />
      <div className="max-w-3xl mx-auto px-4 py-8">
        <h1 className="font-display text-2xl font-bold mb-4">Matches</h1>
        <select value={tournamentId} onChange={(e) => setTournamentId(e.target.value)} className="mb-6 rounded-lg bg-panel2 border border-line px-3 py-2">
          {tournaments.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>

        <div className="glass rounded-xl p-5 mb-6 flex flex-wrap gap-3 items-end">
          <div>
            <label className="text-xs text-white/50">Match Number</label>
            <input type="number" value={matchNumber} onChange={(e) => setMatchNumber(+e.target.value)} className="w-28 mt-1 block rounded-lg bg-panel2 border border-line px-3 py-2" />
          </div>
          <div>
            <label className="text-xs text-white/50">Map</label>
            <input value={map} onChange={(e) => setMap(e.target.value)} placeholder="Bermuda" className="mt-1 block rounded-lg bg-panel2 border border-line px-3 py-2" />
          </div>
          <button onClick={addMatch} className="rounded-lg bg-accent px-4 py-2.5 font-display font-semibold text-sm">+ CREATE MATCH</button>
        </div>

        <div className="space-y-2">
          {matches.map((m) => (
            <div key={m.id} className="glass rounded-xl p-4 flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="font-display font-semibold">MATCH {m.match_number}</div>
                <div className="text-xs text-white/40">{m.map || "Map TBD"}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-display font-bold uppercase px-3 py-1 rounded-full ${m.status === "live" ? "bg-live/20 text-live" : m.status === "completed" ? "bg-white/10 text-white/60" : "bg-accent2/20 text-accent2"}`}>{m.status}</span>
                {m.status === "upcoming" && <button onClick={() => setStatus(m.id, "live")} className="text-xs px-3 py-1.5 rounded-md bg-live/20 text-live font-semibold">START</button>}
                {m.status === "live" && <button onClick={() => setStatus(m.id, "completed")} className="text-xs px-3 py-1.5 rounded-md bg-white/10 font-semibold">END</button>}
                <button onClick={() => remove(m.id)} className="text-xs px-3 py-1.5 rounded-md border border-live/40 text-live">DELETE</button>
              </div>
            </div>
          ))}
          {matches.length === 0 && <p className="text-white/50 text-center py-10">No matches yet.</p>}
        </div>
      </div>
    </div>
  );
}
