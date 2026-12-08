"use client";

import { PageLoader } from "@/components/ui/PageLoader";
import { ManageSessionDialog } from "./ManageSessionDialog";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CalendarDays, CircleDot, Monitor, Plus, RotateCcw } from "lucide-react";
import { getThemeSnapshot, oraGlassStyle, subscribeToTheme } from "@/lib/theme";
import { DashboardAtmosphere } from "@/components/dashboard/DashboardAtmosphere";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { FilterChips } from "@/components/ui/FilterChips";
import type { SessionFilter, SessionRecord } from "@/lib/sessions/types";
import { useBlockTransitions } from "@/hooks/useBlockTransitions";
import { useSessionsManagement } from "@/hooks/useSessionsManagement";
import { PartySessions } from "./PartySessions";
import { AddSessionModal } from "./AddSessionModal";
import { MovieNightCard, StationSessionCard } from "./SessionCard";
import "./Sessions.css";

const filters: { value: SessionFilter; label: string }[] = [
  { value: "all", label: "Toate" },
  { value: "pc", label: "PC" },
  { value: "ps5", label: "PS5" },
  { value: "cinema", label: "Nopți film" },
];

type ModalState = { mode: "gaming" | "movie"; stationId?: string; startNow?: boolean } | null;

export function SessionsManagement({ initialTheme = "dark", employeeName }: { employeeName: string; initialTheme?: "dark" | "light" }) {
  const motionRef = useBlockTransitions<HTMLDivElement>();
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => initialTheme);
  const [filter, setFilter] = useState<SessionFilter>("all");
  const [modal, setModal] = useState<ModalState>(null);
  const [managedSession, setManagedSession] = useState<SessionRecord | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sessions = useSessionsManagement();

  const counts = useMemo(() => ({
    all: sessions.stations.length + sessions.records.filter(record => record.record_kind === "movie").length,
    pc: sessions.stations.filter(station => station.device_type === "pc").length,
    ps5: sessions.stations.filter(station => station.device_type === "ps5").length,
    cinema: sessions.records.filter(record => record.record_kind === "movie").length,
  }), [sessions.records, sessions.stations]);

  const visibleStations = sessions.stations.filter((station) => filter === "all" || station.device_type === filter);
  const visibleMovies = sessions.records.filter((record) => record.record_kind === "movie" && (filter === "all" || filter === "cinema"));
  const gamingByDevice = new Map(sessions.records.filter((record) => record.record_kind === "gaming").map((record) => [record.device_id, record]));

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const saveNotice = (message: string) => setNotice(message);
  const available = sessions.stations.filter(station => station.availability === "available").length;
  const active = sessions.records.filter(record => record.record_kind === "gaming" && ["active", "paused"].includes(record.status)).length;
  const events = sessions.records.filter(record => record.record_kind === "movie").length;

  return (
    <div ref={motionRef} className="sessions-page" data-theme={theme} data-motion-view={filter} data-motion-ready={sessions.hasLoaded}>
      <DashboardAtmosphere />
      {sessions.initialLoading ? <PageLoader label="Se încarcă sesiunile…" /> : <div className="sessions-workspace">

        <div className="sessions-page-heading" data-motion="heading" data-motion-key="heading"><DashboardHeader employeeName={employeeName} initialTheme={initialTheme} title={{ before: "Sesi", accent: "uni" }} subtitle="Stații, sesiuni și seri de film. Totul într-un singur loc." /></div>
        {sessions.hasLoaded ? <>
        <div style={oraGlassStyle} className="sessions-overview" data-motion="surface" data-motion-key="overview" aria-label="Rezumat sesiuni" aria-busy={sessions.loading}>
          <div data-motion="metric" data-motion-key="available"><span data-motion-detail="icon" className="sessions-metric-icon"><Monitor size={18} /></span><div><p>Stații disponibile</p><strong>{available}<small> / {sessions.stations.length}</small></strong></div></div>
          <div data-motion="metric" data-motion-key="active"><span data-motion-detail="icon" className="sessions-metric-icon"><CircleDot size={18} /></span><div><p>Sesiuni în desfășurare</p><strong>{active}</strong></div></div>
          <div data-motion="metric" data-motion-key="events"><span data-motion-detail="icon" className="sessions-metric-icon"><CalendarDays size={18} /></span><div><p>Evenimente programate</p><strong>{events}</strong></div></div>
        </div>
        <div className="sessions-toolbar" data-motion="toolbar" data-motion-key="toolbar">
          <FilterChips style={oraGlassStyle} ariaLabel="Filtre sesiuni" value={filter} onChange={setFilter} items={filters.map(({ value, label }) => ({ value, label, count: sessions.hasLoaded ? counts[value] : undefined }))} />
          <div className="sessions-toolbar-actions"><button type="button" className="sessions-refresh" aria-label="Reîncarcă sesiunile" disabled={sessions.loading} onClick={() => void sessions.refetch()}><RotateCcw size={16} className={sessions.loading ? "animate-spin" : ""} /></button><button type="button" disabled={!sessions.hasLoaded} onClick={() => setModal({ mode: "gaming", startNow: false })} className="sessions-primary"><Plus size={16} /> Adaugă sesiune</button></div>
        </div>
        </> : null}

        {notice ? <div role="status" className="sessions-notice">{notice}</div> : null}
        <span className="sr-only" role="status">{sessions.refreshing ? "Se actualizează sesiunile…" : ""}</span>
        {sessions.error ? <div role="alert" className="sessions-fetch-error"><p>{sessions.hasLoaded ? "Actualizarea nu a reușit. Sunt afișate ultimele date încărcate." : sessions.error}</p><button type="button" disabled={sessions.loading} onClick={() => void sessions.refetch()}><RotateCcw className="size-4" /> Încearcă din nou</button></div> : null}
        {sessions.hasLoaded ? <PartySessions parties={sessions.parties} records={sessions.records} error={sessions.partyError} onManage={setManagedSession} onRefresh={() => void sessions.refetch()} /> : null}
        {sessions.hasLoaded ? (
          <section className="sessions-card-grid" aria-label="Stații și evenimente">
            {visibleStations.map((station) => <StationSessionCard key={station.device_id} station={station} session={gamingByDevice.get(station.device_id)} party={sessions.parties.find(party => party.members.some(member => member.session_id === gamingByDevice.get(station.device_id)?.record_id))} onCreate={(selected) => setModal({ mode: "gaming", stationId: selected.device_id, startNow: true })} onManage={setManagedSession} />)}
            {visibleMovies.map((event) => <MovieNightCard key={event.record_id} event={event} onSchedule={() => setModal({ mode: "movie" })} />)}
            {(filter === "all" || filter === "cinema") && visibleMovies.length === 0 ? <MovieNightCard onSchedule={() => setModal({ mode: "movie" })} /> : null}
          </section>
        ) : null}
        {sessions.hasLoaded && visibleStations.length === 0 && visibleMovies.length === 0 && filter !== "all" && filter !== "cinema" ? <div className="mt-8 rounded-[24px] border border-[#d9a441]/20 bg-white/[.025] p-7 text-center text-sm text-white/55">Nu există sesiuni pentru acest filtru.</div> : null}
      </div>}

      {modal ? <AddSessionModal key={modal ? `${modal.mode}-${modal.stationId ?? "none"}-${modal.startNow ? "now" : "record"}` : "closed"} open={modal !== null} initialMode={modal?.mode ?? "gaming"} initialStartNow={modal?.startNow ?? false} preselectedStationId={modal?.stationId} stations={sessions.stations} searchCustomers={sessions.searchCustomers} onClose={() => setModal(null)} onStartGaming={sessions.createGamingSession} onRecordGaming={sessions.recordGamingSession} onCreateMovie={sessions.createMovieNight} onSaved={saveNotice} /> : null}
      <ManageSessionDialog key={managedSession?.record_id ?? "manage-closed"} session={sessions.records.find(record => record.record_id === managedSession?.record_id) ?? managedSession} party={sessions.parties.find(party => party.members.some(member => member.session_id === managedSession?.record_id))} records={sessions.records} parties={sessions.parties} searchPrepaidCustomers={sessions.searchPrepaidPartyCustomers} onAddPrepaid={sessions.addPrepaidPartyMember} partyError={sessions.partyError} onRefresh={sessions.refetch} onPartyAction={async (input) => { if (managedSession) await sessions.manageParty(managedSession.record_id, input); }} onClose={() => setManagedSession(null)} onFinish={async (cancel) => { if (!managedSession) return; await sessions.finishGamingSession(managedSession.record_id, cancel); saveNotice(cancel ? "Sesiunea a fost anulată." : "Sesiunea a fost încheiată."); setManagedSession(null); }} />
    </div>
  );
}
