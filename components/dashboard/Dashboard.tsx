"use client";

import type { ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, History, RotateCcw } from "lucide-react";
import {
  useDashboardActiveSessions,
  useDashboardHistory,
  useDashboardHistoryCounts,
  useDashboardOverview,
  useDashboardSessionActions,
  useDashboardStations,
} from "@/hooks/useDashboardQueries";
import type { DeviceType, HistoryFilter } from "@/lib/dashboard/types";
import { ActiveSessionCard } from "./ActiveSessionCard";
import { DashboardHeader } from "./DashboardHeader";
import { DashboardStats } from "./DashboardStats";
import { SessionHistory } from "./SessionHistory";
import { DashboardAtmosphere } from "./DashboardAtmosphere";

import { usePremiumTilt } from "@/hooks/usePremiumTilt";
import { useBlockTransitions } from "@/hooks/useBlockTransitions";
import { getThemeSnapshot, oraGlassStyle, subscribeToTheme, type OraTheme } from "@/lib/theme";
import { PageLoader } from "@/components/ui/PageLoader";
import { BorderTrace } from "@/components/ui/BorderTrace";
import "@/components/ui/Workspace.css";
import "./Dashboard.css";

export function Dashboard({ firstName, historyView, employeeName, initialTheme = "dark" }: { firstName: string; historyView: boolean; employeeName: string; initialTheme?: OraTheme }) {
  const dashboardRef = useBlockTransitions<HTMLDivElement>();
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => initialTheme);
  const [initialReady, setInitialReady] = useState(false);
  const synchronizedSessionIdsRef = useRef<Set<string> | null>(null);
  const overview = useDashboardOverview();
  const stations = useDashboardStations();
  const activeSessions = useDashboardActiveSessions();
  const historyCounts = useDashboardHistoryCounts();
  const sessionActions = useDashboardSessionActions();
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>(null);
  const [expiredSessionIds, setExpiredSessionIds] = useState<Set<string>>(() => new Set());
  const history = useDashboardHistory(historyFilter);
  const refetchOverview = overview.refetch;
  const refetchStations = stations.refetch;
  const refetchActiveSessions = activeSessions.refetch;
  const refetchHistory = history.refetch;
  const refetchHistoryCounts = historyCounts.refetch;

  const availableTypes = useMemo(() => new Set(
    (stations.data ?? []).map((station) => station.device_type as DeviceType),
  ), [stations.data]);

  const visibleActiveSessions = useMemo(() => (activeSessions.data ?? []).filter((session) => (
    session.session_status === "paused"
    || (session.remaining_seconds > 0 && !expiredSessionIds.has(session.session_id))
  )), [activeSessions.data, expiredSessionIds]);

  const visibleOverview = useMemo(() => {
    if (!overview.data || activeSessions.data === null) return overview.data;

    const occupiedByType = new Map<DeviceType, Set<string>>();
    visibleActiveSessions.forEach((session) => {
      const occupiedDevices = occupiedByType.get(session.device_type) ?? new Set<string>();
      occupiedDevices.add(session.device_id);
      occupiedByType.set(session.device_type, occupiedDevices);
    });

    return {
      ...overview.data,
      active_sessions: visibleActiveSessions.length,
      pc_occupied: occupiedByType.get("pc")?.size ?? 0,
      ps5_occupied: occupiedByType.get("ps5")?.size ?? 0,
      xbox_occupied: occupiedByType.get("xbox")?.size ?? 0,
      cinema_occupied: occupiedByType.get("cinema")?.size ?? 0,
    };
  }, [activeSessions.data, overview.data, visibleActiveSessions]);

  const refreshRelatedDashboardData = useCallback(() => Promise.all([
    refetchOverview(),
    refetchStations(),
    refetchHistory(),
    refetchHistoryCounts(),
  ]), [refetchHistory, refetchHistoryCounts, refetchOverview, refetchStations]);

  const refreshLiveData = useCallback((expiredSessionId: string) => {
    setExpiredSessionIds((current) => {
      const next = new Set(current);
      next.add(expiredSessionId);
      return next;
    });

    void refetchActiveSessions();
  }, [refetchActiveSessions]);

  const updateSession = useCallback(async (sessionId: string, action: "extend-30" | "extend-60" | "finish") => {
    if (action === "finish") await sessionActions.finish(sessionId);
    else await sessionActions.extend(sessionId, action === "extend-30" ? 30 : 60);
    await Promise.all([
      refetchActiveSessions(),
      refetchOverview(),
      refetchStations(),
      refetchHistory(),
      refetchHistoryCounts(),
    ]);
  }, [refetchActiveSessions, refetchHistory, refetchHistoryCounts, refetchOverview, refetchStations, sessionActions]);

  useEffect(() => {
    if (activeSessions.loading || activeSessions.error || activeSessions.data === null) return;

    const currentSessionIds = new Set(activeSessions.data.map((session) => session.session_id));
    const previousSessionIds = synchronizedSessionIdsRef.current;
    const sessionsChanged = previousSessionIds !== null && (
      previousSessionIds.size !== currentSessionIds.size
      || Array.from(previousSessionIds).some((sessionId) => !currentSessionIds.has(sessionId))
    );

    synchronizedSessionIdsRef.current = currentSessionIds;
    if (sessionsChanged) void refreshRelatedDashboardData();
  }, [activeSessions.data, activeSessions.error, activeSessions.loading, refreshRelatedDashboardData]);

  const initialLoading = overview.loading || stations.loading || activeSessions.loading || historyCounts.loading || history.loading;
  if (!initialReady && !initialLoading) setInitialReady(true);

  return (
    <div ref={dashboardRef} className="home-page" data-theme={theme} data-motion-ready={initialReady} data-motion-view={historyView ? "history" : "active"}>
      <DashboardAtmosphere />
      {!initialReady ? <PageLoader label="Se încarcă pagina principală…" /> : <div className="home-workspace">
        <div className="home-heading" data-motion="heading" data-motion-key="home-heading"><DashboardHeader employeeName={employeeName} initialTheme={initialTheme} firstName={firstName} subtitle="O privire de ansamblu asupra spațiului ORA." /></div>

        <div data-dashboard-stats className="mt-5">
          {overview.error || !visibleOverview ? (
            <DashboardError message="Statisticile nu au putut fi încărcate." onRetry={overview.refetch} />
          ) : <DashboardStats overview={visibleOverview} />}
        </div>

        {stations.error ? (
          <div className="mt-4 flex items-center justify-between rounded-xl border border-amber-400/15 bg-amber-950/10 px-4 py-3 text-xs text-white/55">
            <span>Starea stațiilor nu a putut fi actualizată.</span>
            <button type="button" onClick={stations.refetch} className="cursor-pointer text-[#e7a52d]">Reîncearcă</button>
          </div>
        ) : null}

        <div key={historyView ? "history" : "standard"} data-dashboard-view className="home-body">
          {historyView ? (
            <FullHistory
              history={history}
              counts={historyCounts.data}
              availableTypes={availableTypes}
              filter={historyFilter}
              onFilterChange={setHistoryFilter}
            />
          ) : (
            <StandardDashboard
              activeSessions={{ ...activeSessions, data: visibleActiveSessions }}
              history={history}
              historyCounts={historyCounts.data}
              availableTypes={availableTypes}
              historyFilter={historyFilter}
              onHistoryFilterChange={setHistoryFilter}
              onExpire={refreshLiveData}
              onUpdateSession={updateSession}
            />
          )}
        </div>
      </div>}
    </div>
  );
}

type HistoryState = ReturnType<typeof useDashboardHistory>;
type ActiveState = ReturnType<typeof useDashboardActiveSessions>;

function StandardDashboard({
  activeSessions,
  history,
  historyCounts,
  availableTypes,
  historyFilter,
  onHistoryFilterChange,
  onExpire,
  onUpdateSession,
}: {
  activeSessions: ActiveState;
  history: HistoryState;
  historyCounts: ReturnType<typeof useDashboardHistoryCounts>["data"];
  availableTypes: Set<DeviceType>;
  historyFilter: HistoryFilter;
  onHistoryFilterChange: (filter: HistoryFilter) => void;
  onExpire: (sessionId: string) => void;
  onUpdateSession: (sessionId: string, action: "extend-30" | "extend-60" | "finish") => Promise<void>;
}) {
  const sessions = activeSessions.data ?? [];
  const showEmpty = !activeSessions.loading && !activeSessions.error && sessions.length === 0;
  const emptyTiltRef = usePremiumTilt<HTMLDivElement>(showEmpty);

  return (
    <section>
      <div data-motion="toolbar" data-motion-key="section-title" data-dashboard-section-title className="mb-5 flex items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-white sm:text-2xl">Sesiuni <span className="text-[#e7a52d]">active</span></h2>
        {sessions.length > 0 ? (
          <DashboardViewLink href="/dashboard?view=history" className="inline-flex items-center gap-2 text-sm font-medium text-white/55 transition-colors duration-300 hover:text-[#e7a52d] focus-visible:outline-none focus-visible:text-[#e7a52d]">
            <History className="size-4" /> Istoric
          </DashboardViewLink>
        ) : null}
      </div>

      <div data-dashboard-body>
        {activeSessions.error ? (
          <DashboardError message="Sesiunile active nu au putut fi încărcate." onRetry={activeSessions.refetch} />

        ) : showEmpty ? (
          <div className="home-empty-layout">
            <div data-motion="card" data-motion-key="empty">
            <div ref={emptyTiltRef} className="home-empty home-panel ora-tilt-card" style={oraGlassStyle}>
              <BorderTrace />
              <span className="home-eyebrow">ORA · LIVE</span>
              <h3>Pregătiți pentru următoarea rundă</h3>
              <p>Nu sunt sesiuni active acum. Stațiile sunt pregătite pentru clienții tăi.</p>
              <Link href="/sessions" className="home-primary">Vezi stațiile <span aria-hidden="true">↗</span></Link>
            </div>
            </div>
            <SessionHistory
              variant="compact"
              items={history.items}
              counts={historyCounts}
              filter={historyFilter}
              availableTypes={availableTypes}
              loading={history.loading}
              error={history.error}
              page={history.page}
              pageCount={history.pageCount}
              hasPreviousPage={history.hasPreviousPage}
              hasNextPage={history.hasNextPage}
              onFilterChange={onHistoryFilterChange}
              onPreviousPage={history.previousPage}
              onNextPage={history.nextPage}
              onRetry={history.refetch}
            />
          </div>
        ) : (
          <div className="grid gap-6 xl:grid-cols-2">
            {sessions.map((session) => {
              const isOnlyActiveSession = sessions.length === 1;
              return (
                <div key={session.session_id} className={isOnlyActiveSession ? "xl:col-span-2 xl:w-full" : undefined}>
                  <ActiveSessionCard session={session} onExpire={onExpire} onUpdate={onUpdateSession} featured={isOnlyActiveSession} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function FullHistory({ history, counts, availableTypes, filter, onFilterChange }: {
  history: HistoryState;
  counts: ReturnType<typeof useDashboardHistoryCounts>["data"];
  availableTypes: Set<DeviceType>;
  filter: HistoryFilter;
  onFilterChange: (filter: HistoryFilter) => void;
}) {
  return (
    <section>
      <div data-motion="toolbar" data-motion-key="section-title" data-dashboard-section-title className="mb-5 flex items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-white sm:text-2xl">Istoric <span className="text-[#e7a52d]">Sesiuni</span></h2>
        <DashboardViewLink href="/dashboard" className="inline-flex items-center gap-2 text-sm font-medium text-white/55 transition-colors hover:text-[#e7a52d]"><ArrowLeft className="size-4" /> Înapoi</DashboardViewLink>
      </div>
      <div data-dashboard-body>
        <SessionHistory
          variant="full"
          items={history.items}
          counts={counts}
          filter={filter}
          availableTypes={availableTypes}
          loading={history.loading}
          error={history.error}
          page={history.page}
          pageCount={history.pageCount}
          hasPreviousPage={history.hasPreviousPage}
          hasNextPage={history.hasNextPage}
          onFilterChange={onFilterChange}
          onPreviousPage={history.previousPage}
          onNextPage={history.nextPage}
          onRetry={history.refetch}
        />
      </div>
    </section>
  );
}

function DashboardError({ message, onRetry }: { message: string; onRetry: () => Promise<void> }) {
  return (
    <div className="grid min-h-28 place-items-center rounded-[18px] border border-red-400/15 bg-red-950/10 text-center">
      <div>
        <p className="text-sm text-white/65">{message}</p>
        <button type="button" onClick={() => void onRetry()} className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-[#e7a52d]"><RotateCcw className="size-4" /> Încearcă din nou</button>
      </div>
    </div>
  );
}

function DashboardViewLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  return <Link href={href} scroll={false} className={className}>{children}</Link>;
}
