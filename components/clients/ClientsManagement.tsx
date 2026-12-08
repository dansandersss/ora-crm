"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, CirclePlay, LoaderCircle, Pause, Plus, RefreshCw, Search, X } from "lucide-react";
import { useSharedClock } from "@/hooks/useSharedClock";
import { Modal } from "@/components/ui/Modal";
import { PageLoader } from "@/components/ui/PageLoader";
import { BorderTrace } from "@/components/ui/BorderTrace";
import { FilterChips } from "@/components/ui/FilterChips";
import { DashboardAtmosphere } from "@/components/dashboard/DashboardAtmosphere";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { useBlockTransitions } from "@/hooks/useBlockTransitions";
import { useClientsManagement } from "@/hooks/useClientsManagement";
import { getThemeSnapshot, oraGlassStyle, subscribeToTheme, type OraTheme } from "@/lib/theme";
import { getClientLiveState, getClientSessionRemaining } from "@/lib/clients/live-session";
import { formatDuration, formatOraDate } from "@/lib/dashboard/format";
import type { ClientDetail, ClientFormValues, ClientListItem, ClientLiveSession, ClientWallet } from "@/lib/clients/types";
import { ClientAvatar, ClientStatusBadge } from "./ClientAvatar";
import { ClientAccess } from "./ClientAccess";
import { ClientFormModal } from "./ClientFormModal";
import "@/components/ui/Workspace.css";
import "./Clients.css";

export function ClientsManagement({ employeeName, initialTheme = "dark" }: { employeeName: string; initialTheme?: OraTheme }) {
  const crm = useClientsManagement();
  const now = useSharedClock();
  const motionRef = useBlockTransitions<HTMLDivElement>();
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => initialTheme);
  const [initialReady, setInitialReady] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const pages = Math.max(1, Math.ceil(crm.total / crm.pageSize));
  // The full-page loader belongs to the first request only; searches keep the workspace visible.
  if (!initialReady && !crm.loading) setInitialReady(true);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const saveNew = async (values: ClientFormValues) => {
    await crm.save(values);
    setNotice("Clientul a fost adăugat.");
  };

  return <div ref={motionRef} className="clients-page" data-theme={theme} data-motion-ready={initialReady}>
    <DashboardAtmosphere />
    {!initialReady ? <PageLoader label="Se încarcă clienții…" /> : <div className="clients-workspace">
      <div className="clients-heading" data-motion="heading" data-motion-key="clients-heading">
        <DashboardHeader title={{ before: "Clien", accent: "ți" }} subtitle="Comunitatea ORA, într-un singur loc." employeeName={employeeName} initialTheme={initialTheme} />
      </div>

      <div className="clients-toolbar" data-motion="toolbar" data-motion-key="clients-toolbar">
        <div className="clients-search" style={oraGlassStyle}>
          <Search size={18} aria-hidden="true" />
          <input aria-label="Caută clienți după nume sau telefon" value={crm.search} onChange={event => crm.setSearch(event.target.value)} placeholder="Caută după nume sau telefon" />
          {crm.search ? <button type="button" aria-label="Șterge căutarea" onClick={() => crm.setSearch("")}><X size={16} /></button> : null}
        </div>
        <div className="clients-toolbar-actions">
          <button type="button" className="clients-refresh" aria-label="Actualizează clienții" disabled={crm.loading} onClick={() => void crm.refetch()} style={oraGlassStyle}>
            <RefreshCw size={18} className={crm.loading ? "animate-spin" : undefined} />
          </button>
          <button type="button" onClick={() => setCreateOpen(true)} className="clients-primary"><Plus size={18} />Client nou</button>
        </div>
      </div>

      <div className="clients-filters" data-motion="surface" data-motion-key="clients-filters">
        <FilterChips style={oraGlassStyle} ariaLabel="Filtre clienți" value={crm.status} onChange={crm.setStatus} items={[
          { value: "all", label: "Toți", count: crm.counts.all_count },
          { value: "active", label: "Activi", count: crm.counts.active_count },
          { value: "blocked", label: "Blocați", count: crm.counts.blocked_count },
        ]} />
        <p className="clients-result-count" aria-live="polite">{crm.loading ? "Se actualizează…" : crm.error ? "" : `${crm.total} ${crm.total === 1 ? "client" : "clienți"}`}</p>
      </div>
      {notice ? <div role="status" className="clients-notice" style={oraGlassStyle}>{notice}</div> : null}

      {crm.error && crm.clients.length > 0 ? <div role="alert" className="clients-notice">{crm.error}</div> : null}
      <section className="clients-results" aria-label="Lista clienților" aria-busy={crm.loading}>
        <ClientsList now={now} clients={crm.clients} error={crm.error} hasSearch={Boolean(crm.search)} onRetry={() => void crm.refetch()} onOpen={setSelectedId} onClear={() => crm.setSearch("")} />
        {crm.total > crm.pageSize ? <nav aria-label="Paginare clienți" className="clients-pagination" style={oraGlassStyle}>
          <p>Pagina {crm.page + 1} din {pages}</p>
          <div>
            <button type="button" aria-label="Pagina anterioară" disabled={crm.page === 0 || crm.loading} onClick={() => crm.setPage(crm.page - 1)}><ChevronLeft size={17} /></button>
            <button type="button" aria-label="Pagina următoare" disabled={crm.page + 1 >= pages || crm.loading} onClick={() => crm.setPage(crm.page + 1)}><ChevronRight size={17} /></button>
          </div>
        </nav> : null}
      </section>
    </div>}
    <ClientFormModal open={createOpen} onClose={() => setCreateOpen(false)} onSave={saveNew} />
    {selectedId ? <ClientPreviewPanel id={selectedId} onClose={() => setSelectedId(null)} getDetail={crm.getDetail} getWallet={crm.getWallet} /> : null}
  </div>;
}

function ClientsList({ clients, now, error, hasSearch, onRetry, onOpen, onClear }: { now: number; clients: ClientListItem[]; error: string | null; hasSearch: boolean; onRetry: () => void; onOpen: (id: string) => void; onClear: () => void }) {
  if (error && !clients.length) return <Empty icon={<RefreshCw size={24} />} title={error} action="Încearcă din nou" onAction={onRetry} />;
  if (!clients.length) return <Empty icon={<Search size={24} />} title={hasSearch ? "Nu am găsit clienți care corespund căutării." : "Nu există clienți pentru acest filtru."} action={hasSearch ? "Șterge căutarea" : undefined} onAction={hasSearch ? onClear : undefined} />;
  return <div className="clients-list">{clients.map(client => <button key={client.id} type="button" onClick={() => onOpen(client.id)} className="clients-row" style={oraGlassStyle} data-motion="card" data-motion-key={`client:${client.id}`}>
    <BorderTrace radius={17} />
    <span className="clients-identity">
      <ClientAvatar name={client.full_name} avatarUrl={client.avatar_url} />
      <span className="clients-identity-copy"><strong>{client.full_name || "Fără nume"}</strong><span>{client.phone}</span></span>
    </span>
    <ClientSessionStatus sessions={client.active_sessions ?? []} now={now} />
    <span className="clients-row-status"><ClientStatusBadge status={client.status} /></span>
    <span className="clients-points"><span className="clients-field-label">ORA Points</span><strong>{client.loyalty_points} <small>P</small></strong></span>
    <span className="clients-last-visit"><span className="clients-field-label">Ultima vizită</span><span>{client.last_visit_at ? formatOraDate(client.last_visit_at) : "Fără vizite"}</span></span>
    <ChevronRight className="clients-row-chevron" size={18} aria-hidden="true" />
  </button>)}</div>;
}

function ClientSessionStatus({ sessions, now }: { sessions: ClientLiveSession[]; now: number }) {
  const live = getClientLiveState(sessions, now);
  if (!live.current.length) return <span className="clients-session is-idle">{live.label}</span>;
  return <span className={`clients-session ${live.paused ? "is-paused" : "is-playing"}`}>
    {live.current.map(session => {
      const remaining = getClientSessionRemaining(session, now);
      const paused = session.status === "paused";
      return <span className="clients-session-entry" key={session.id}>
        <span className="clients-session-badge" title={paused ? "Sesiune în pauză" : "Timp rămas în sesiune"}>
          {paused ? <Pause size={12} aria-hidden="true" /> : <CirclePlay size={13} aria-hidden="true" />}
          {remaining === null ? <span>În pauză</span> : <><strong role="timer" aria-live="off" aria-label={paused ? "Timp rămas, sesiune în pauză" : "Timp rămas"}>{formatDuration(remaining)}</strong><span className="clients-session-timer-label">{paused ? "pauză" : "rămas"}</span></>}
        </span>
        <span className="clients-session-station" title={session.device_name}>{session.device_name}</span>
      </span>;
    })}
  </span>;
}

function Empty({ icon, title, action, onAction }: { icon: ReactNode; title: string; action?: string; onAction?: () => void }) {
  return <div className="clients-empty" style={oraGlassStyle} role="status">
    <span>{icon}</span><p>{title}</p>
    {action && onAction ? <button type="button" onClick={onAction}>{action}</button> : null}
  </div>;
}

function ClientPreviewPanel({ id, onClose, getDetail, getWallet }: { id: string; onClose: () => void; getDetail: (id: string) => Promise<ClientDetail | null>; getWallet: (id: string) => Promise<ClientWallet> }) {
  const [client, setClient] = useState<ClientDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState<ClientWallet | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [detail, balance] = await Promise.all([getDetail(id), getWallet(id)]);
        if (active) { setClient(detail); setWallet(balance); setError(null); }
      } catch {
        if (active) { setClient(null); setWallet(null); setError("Rezumatul nu a putut fi încărcat. Închide și încearcă din nou."); }
      } finally { if (active) setLoading(false); }
    };
    void load();
    return () => { active = false; };
  }, [getDetail, getWallet, id]);

  return <Modal ariaLabel="Rezumat client" variant="drawer" onClose={onClose} className="clients-preview">
    {loading ? <div role="status" className="clients-preview-loading"><LoaderCircle size={28} className="animate-spin" /><span className="sr-only">Se încarcă rezumatul…</span></div> : client ? <>
      <div className="clients-preview-identity"><ClientAvatar name={client.full_name} avatarUrl={client.avatar_url} size="lg" /><div><h2>{client.full_name || "Fără nume"}</h2><p>{client.phone}</p><ClientStatusBadge status={client.status} /></div></div>
      <div className="clients-preview-stats">
        <PreviewStat label="ORA Points" value={`${client.loyalty_points} P`} />
        <PreviewStat label="Sesiuni" value={String(client.total_sessions)} />
        <PreviewStat label="Timp disponibil" value={`${Math.floor((wallet?.prepaid_minutes ?? 0) / 60)}h ${(wallet?.prepaid_minutes ?? 0) % 60} min`} />
        <PreviewStat label="Timp total jucat" value={`${Math.floor(client.total_spent_seconds / 3600)}h ${Math.floor((client.total_spent_seconds % 3600) / 60)} min`} />
        <PreviewStat label="Ultima vizită" value={client.last_visit_at ? formatOraDate(client.last_visit_at) : "—"} />
      </div>
      <div className="clients-preview-actions">
        <ClientAccess userId={client.id} name={client.full_name} phone={client.phone} disabled={client.status !== "active"} />
        <Link href={`/clients/${id}`} onClick={onClose} className="clients-profile-link">Vezi profilul complet<ChevronRight size={17} aria-hidden="true" /></Link>
      </div>
    </> : <p role="alert" className="clients-preview-error">{error ?? "Clientul nu a fost găsit."}</p>}
  </Modal>;
}

function PreviewStat({ label, value }: { label: string; value: string }) {
  return <div className="clients-preview-stat" style={oraGlassStyle}><p>{label}</p><strong>{value}</strong></div>;
}
