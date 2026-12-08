"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, SlidersHorizontal } from "lucide-react";
import { DashboardAtmosphere } from "@/components/dashboard/DashboardAtmosphere";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { PageLoader } from "@/components/ui/PageLoader";
import { BorderTrace } from "@/components/ui/BorderTrace";
import { Modal } from "@/components/ui/Modal";
import { useBlockTransitions } from "@/hooks/useBlockTransitions";
import { useClientProfile } from "@/hooks/useClientProfile";
import { getThemeSnapshot, oraGlassStyle, subscribeToTheme, type OraTheme } from "@/lib/theme";
import { formatDuration, formatMdl, formatOraDate, formatOraTime } from "@/lib/dashboard/format";
import type { ClientDetail, ClientSession } from "@/lib/clients/types";
import { ClientActiveSessionStat } from "./ClientActiveSessionStat";
import { ClientAccess } from "./ClientAccess";
import { ClientBalanceActions } from "./ClientBalanceActions";
import { ClientAvatar, ClientStatusBadge } from "./ClientAvatar";
import { ClientFormModal } from "./ClientFormModal";
import "@/components/ui/Workspace.css";
import "./Clients.css";
import "./ClientProfile.css";

type Tab = "history" | "information";
const shortDate = (value: string) => new Intl.DateTimeFormat("ro-RO", { timeZone: "Europe/Chisinau", day: "2-digit", month: "2-digit", year: "2-digit" }).format(new Date(value));

export function ClientProfile({ clientId, employeeName, initialTheme = "dark" }: { clientId: string; employeeName: string; initialTheme?: OraTheme }) {
  const profile = useClientProfile(clientId);
  const motionRef = useBlockTransitions<HTMLDivElement>();
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => initialTheme);
  const [initialReady, setInitialReady] = useState(false);
  const [tab, setTab] = useState<Tab>("history");
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const client = profile.client;
  if (!initialReady && !profile.loading) setInitialReady(true);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const reload = async () => {
    setRefreshing(true);
    try { await profile.refresh(Boolean(client)); }
    finally { setRefreshing(false); }
  };
  const updateStatus = async () => {
    if (!client) return;
    const next = client.status === "active" ? "blocked" : "active";
    setSaving(true);
    try {
      await profile.setStatus(next);
      setNotice(next === "blocked" ? "Contul a fost blocat." : "Contul a fost deblocat.");
      setConfirming(false);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nu s-a putut actualiza contul.");
    } finally { setSaving(false); }
  };

  return <div ref={motionRef} className="clients-page client-profile" data-theme={theme} data-motion-ready={initialReady}>
    <DashboardAtmosphere />
    {!initialReady ? <PageLoader label="Se încarcă profilul clientului…" /> : <div className="clients-workspace">
      <div className="clients-heading" data-motion="heading" data-motion-key="profile-heading">
        <DashboardHeader title={{ before: `${client?.full_name || "Client"} `, accent: "Profil" }} subtitle={null} employeeName={employeeName} initialTheme={initialTheme} leading={<Link href="/clients" className="client-profile-back" aria-label="Înapoi la clienți"><ChevronLeft size={18} aria-hidden="true" /></Link>} />
      </div>
      {profile.error && client ? <div role="alert" className="client-profile-notice">{profile.error}<button disabled={refreshing} onClick={() => void reload()}>Reîncarcă</button></div> : null}
      {notice ? <div role="status" className="client-profile-notice">{notice}</div> : null}
      <p className="sr-only" role="status">{refreshing ? "Se actualizează profilul…" : ""}</p>
      {!client ? <Failure message={profile.error ?? "Clientul nu a fost găsit."} busy={profile.loading || refreshing} onRetry={() => void reload()} /> : <div className="client-profile-layout">
        <section className="client-profile-content" aria-label="Date și istoric client">
          <div className="client-profile-identity" data-motion="toolbar" data-motion-key="client-identity">
            <ClientAvatar name={client.full_name} avatarUrl={client.avatar_url} size="lg" />
            <div><h2>{client.full_name || "Fără nume"}</h2><p>{client.phone}</p>{client.status === "blocked" ? <ClientStatusBadge status={client.status} /> : null}</div>
          </div>
          <div className="client-stats">
            <Stat label="ORA Points" value={`${client.loyalty_points} P`} accent />
            <Stat label="Membru din" value={shortDate(client.created_at)} />
            {profile.wallet?.active_session ? <ClientActiveSessionStat session={profile.wallet.active_session} onExpire={() => void profile.refresh(true)} /> : <Stat label="Ultima vizită" value={client.last_visit_at ? shortDate(client.last_visit_at) : "—"} tooltip={client.last_visit_at ? `${formatOraDate(client.last_visit_at)}, ${formatOraTime(client.last_visit_at)}` : "Clientul nu are încă o vizită înregistrată."} />}
            <Stat label="Sesiuni totale" value={String(client.total_sessions)} />
          </div>
          <div className="client-profile-tabs-row" data-motion="toolbar" data-motion-key="profile-tabs">
            <div className="client-profile-tabs" role="tablist" aria-label="Conținut profil" style={oraGlassStyle}>
              <TabButton id="history" active={tab === "history"} onClick={() => setTab("history")}>Istoric Sesiuni</TabButton>
              <TabButton id="information" active={tab === "information"} onClick={() => setTab("information")}>Informații</TabButton>
            </div>
            <a href="#client-quick-actions" className="client-actions-shortcut"><SlidersHorizontal size={15} aria-hidden="true" />Acțiuni rapide</a>
          </div>
          <div key={tab} id="client-tab-panel" role="tabpanel" aria-labelledby={`client-tab-${tab}`} tabIndex={0}>
            {tab === "history" ? <>
              <SessionHistory sessions={profile.history} />
              {profile.historyError ? <p role="alert" className="client-history-error">{profile.historyError}</p> : null}
              {profile.hasMore ? <button type="button" disabled={profile.loadingMore} onClick={() => void profile.loadMore()} className="client-load-more">{profile.loadingMore ? "Se încarcă…" : "Mai multe sesiuni"}</button> : null}
            </> : <Information client={client} />}
          </div>
        </section>
        <QuickActions client={client} balanceActions={<ClientBalanceActions client={client} wallet={profile.wallet} onStart={async input => { await profile.startPrepaid(input); setNotice("Sesiunea a fost pornită din timpul preplătit."); }} onAdjust={profile.adjust} />} onEdit={() => setEditing(true)} onStatus={() => setConfirming(true)} refreshing={refreshing || profile.loading} onRefresh={() => void reload()} />
      </div>}
    </div>}
    {client ? <ClientFormModal open={editing} initialValues={{ fullName: client.full_name ?? "", phone: client.phone }} onClose={() => setEditing(false)} onSave={async values => { await profile.save(values); setNotice("Datele clientului au fost actualizate."); }} /> : null}
    {client && confirming ? <StatusDialog client={client} saving={saving} onCancel={() => setConfirming(false)} onConfirm={() => void updateStatus()} /> : null}
  </div>;
}

function Failure({ message, busy, onRetry }: { message: string; busy: boolean; onRetry: () => void }) {
  return <div className="client-profile-failure client-panel" role="alert" style={oraGlassStyle}><p>{message}</p><button type="button" disabled={busy} onClick={onRetry}><RefreshCw size={16} />{busy ? "Se încarcă…" : "Încearcă din nou"}</button></div>;
}
function Stat({ label, value, tooltip, accent }: { label: string; value: string; tooltip?: string; accent?: boolean }) {
  return <div className={`client-profile-stat client-panel ${accent ? "is-accent" : ""}`} style={oraGlassStyle} data-motion="metric" data-motion-key={label} title={tooltip} tabIndex={tooltip ? 0 : undefined} aria-label={tooltip ? `${label}: ${value}. ${tooltip}` : undefined}>
    <strong>{value}</strong><p>{label}</p>
  </div>;
}

function TabButton({ id, active, children, onClick }: { id: Tab; active: boolean; children: React.ReactNode; onClick: () => void }) { return <button type="button" role="tab" id={`client-tab-${id}`} aria-controls="client-tab-panel" aria-selected={active} tabIndex={active ? 0 : -1} onKeyDown={event => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) { event.preventDefault(); const tabs = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]'); const next = event.key === "Home" ? tabs?.[0] : event.key === "End" ? tabs?.[1] : Array.from(tabs ?? []).find(button => button !== event.currentTarget); next?.focus(); next?.click(); } }} onClick={onClick} className="client-profile-tab">{children}</button>; }

function SessionHistory({ sessions }: { sessions: ClientSession[] }) {
  return <section className="client-profile-history client-panel" style={oraGlassStyle} aria-label="Istoric sesiuni">
    {sessions.length ? sessions.map(session => <article key={session.id} className="client-history-row" data-motion="card" data-motion-key={`history:${session.id}`}>
      <div className="client-history-device"><DeviceIcon type={session.device_type} /><div><h3>{session.device_name || "Stație"}</h3><p>{shortDate(session.starts_at)} · {formatOraTime(session.starts_at)} – {formatOraTime(session.ends_at)}</p></div></div>
      <p className="client-history-duration">{formatDuration(session.duration_seconds)}</p>
      <div className="client-history-price"><strong>{formatMdl(session.price_mdl)}</strong><p>{session.payment_recorded ? `Încasat: ${formatMdl(session.amount_mdl)}` : "Plată neînregistrată"}</p></div>
      <span className="client-history-points" title={session.points_detail.map(point => `${point.amount > 0 ? "+" : ""}${point.amount} P · ${{ hour_played: "Ore jucate", first_visit: "Prima vizită", five_visits: "5 vizite", ten_hours: "10 ore jucate", pc_and_xbox: "PC și Xbox" }[point.reason] ?? point.reason}`).join("\n") || "Fără puncte câștigate în această sesiune"}>{Number(session.points) > 0 ? "+" : ""}{session.points} P</span>
    </article>) : <p className="client-history-empty">Clientul nu are sesiuni înregistrate.</p>}
  </section>;
}
function DeviceIcon({ type }: { type: string }) {
  const asset = type === "ps5" ? "/assets/playstation-icon.svg" : "/assets/pc-icon.svg";
  return <span className="client-history-icon" aria-hidden="true"><span style={{ WebkitMask: `url(${asset}) center / contain no-repeat`, mask: `url(${asset}) center / contain no-repeat` }} /></span>;
}
function Information({ client }: { client: ClientDetail }) {
  return <dl className="client-profile-information client-panel" style={oraGlassStyle} data-motion="surface" data-motion-key="profile-information">
    {[["Nume complet", client.full_name || "—"], ["Număr de telefon", client.phone], ["Membru din", formatOraDate(client.created_at)], ["ORA Points", `${client.loyalty_points} P`], ["Sesiuni totale", String(client.total_sessions)], ["Status cont", client.status === "active" ? "Activ" : "Blocat"]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>;
}
function QuickActions({ client, onEdit, onStatus, balanceActions, refreshing, onRefresh }: { client: ClientDetail; onEdit: () => void; onStatus: () => void; balanceActions: ReactNode; refreshing: boolean; onRefresh: () => void }) {
  const blocked = client.status === "blocked";
  return <aside id="client-quick-actions" className="client-quick-actions client-panel" style={oraGlassStyle} data-motion="card" data-motion-key="quick-actions" aria-labelledby="quick-actions-title" tabIndex={-1}>
    <BorderTrace />
    <div className="client-quick-actions-heading"><h2 id="quick-actions-title">Acțiuni <span>rapide</span></h2><button type="button" className="client-profile-refresh" aria-label="Reîncarcă profilul" disabled={refreshing} onClick={onRefresh}><RefreshCw size={16} className={refreshing ? "animate-spin" : undefined} /></button></div>
    {balanceActions}
    <div className="client-account-actions">
      <ClientAccess userId={client.id} name={client.full_name} phone={client.phone} disabled={blocked} />
      <button type="button" onClick={onEdit} className="client-edit-action">Editează datele clientului</button>
      <button type="button" onClick={onStatus} className={`client-status-action ${blocked ? "is-unblock" : "is-block"}`}>
        <span aria-hidden="true" className="client-status-icon" style={{ WebkitMask: `url(${blocked ? "/assets/right-chevron.svg" : "/assets/block.svg"}) center / contain no-repeat`, mask: `url(${blocked ? "/assets/right-chevron.svg" : "/assets/block.svg"}) center / contain no-repeat` }} />
        <span><strong>{blocked ? "Deblochează contul" : "Blochează contul"}</strong><span>{blocked ? "Redă accesul la serviciile ORA" : "Utilizatorul nu va mai putea accesa serviciile ORA"}</span></span>
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  </aside>;
}
function StatusDialog({ client, saving, onCancel, onConfirm }: { client: ClientDetail; saving: boolean; onCancel: () => void; onConfirm: () => void }) { const block = client.status === "active"; return <Modal titleId="status-dialog-title" busy={saving} onClose={onCancel}><section><h2 id="status-dialog-title" className="text-xl font-bold text-white">{block ? "Blochezi acest client?" : "Deblochezi acest client?"}</h2><p className="mt-2 text-sm leading-6 text-white/60">{block ? "Clientul nu va mai putea accesa serviciile ORA. Istoricul lui rămâne păstrat." : "Clientul va primi din nou acces la serviciile ORA."}</p><div className="mt-6 flex justify-end gap-3"><button type="button" onClick={onCancel} disabled={saving} className="h-10 cursor-pointer px-3 text-sm font-semibold text-white/55">Renunță</button><button type="button" onClick={onConfirm} disabled={saving} className={`h-10 cursor-pointer rounded-xl px-4 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-60 ${block ? "bg-red-500 text-white" : "client-unblock-confirm"}`}>{saving ? "Se salvează…" : block ? "Blochează" : "Deblochează"}</button></div></section></Modal>; }
