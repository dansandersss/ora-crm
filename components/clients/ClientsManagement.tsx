"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import Link from "next/link";
import { ChevronLeft, ChevronRight, LoaderCircle, Plus, RefreshCw, Search } from "lucide-react";
import { DashboardAtmosphere } from "@/components/dashboard/DashboardAtmosphere";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { formatOraDate } from "@/lib/dashboard/format";
import type { ClientDetail, ClientFormValues, ClientListItem, ClientWallet } from "@/lib/clients/types";
import { useClientsManagement } from "@/hooks/useClientsManagement";
import { ClientAvatar, ClientStatusBadge } from "./ClientAvatar";
import { ClientFormModal } from "./ClientFormModal";
import { FilterChips } from "@/components/ui/FilterChips";

export function ClientsManagement() {
  const crm = useClientsManagement(); const [createOpen, setCreateOpen] = useState(false); const [selectedId, setSelectedId] = useState<string | null>(null); const [notice, setNotice] = useState<string | null>(null);
  const showNotice = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(null), 4000); };
  const saveNew = async (values: ClientFormValues) => { await crm.save(values); showNotice("Clientul a fost adăugat."); };
  const pages = Math.max(1, Math.ceil(crm.total / crm.pageSize));
  return <div className="relative min-h-full"><DashboardAtmosphere /><div className="relative z-10 mx-auto w-full max-w-[1164px] px-1 py-2 sm:px-2"><DashboardHeader title={{ before: "Clien", accent: "ți" }} subtitle={null} />
    <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center"><label className="relative w-full md:max-w-[570px]"><span aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 z-10 size-5 -translate-y-1/2 bg-[#efb349]" style={{ WebkitMask: "url(/assets/Search.svg) center / contain no-repeat", mask: "url(/assets/Search.svg) center / contain no-repeat" }} /><input value={crm.search} onChange={(event) => crm.setSearch(event.target.value)} className="h-12 w-full rounded-2xl border border-[#d9a441]/35 bg-black/25 pl-12 pr-4 text-sm text-white outline-none backdrop-blur-[22px] backdrop-saturate-150 transition-all duration-300 placeholder:text-white/52 hover:border-[#d9a441]/55 focus:border-[#efb349] focus:bg-black/20 focus:shadow-[0_0_22px_rgba(217,164,65,.13)]" placeholder="Caută după nume sau telefon" /></label><button type="button" onClick={() => setCreateOpen(true)} className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-2xl border border-[#d9a441]/60 bg-black/20 px-6 text-base font-semibold text-white backdrop-blur-[22px] backdrop-saturate-150 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#efb349] hover:bg-[#d9a441]/[.09] hover:shadow-[0_10px_25px_rgba(0,0,0,.2),0_0_22px_rgba(217,164,65,.12)] active:translate-y-0 md:w-auto md:min-w-[210px]"><Plus className="size-5 text-[#efb349]" />Client nou</button></div>
    <div className="mt-5"><FilterChips ariaLabel="Filtre clienți" value={crm.status} onChange={crm.setStatus} items={[{ value: "all", label: "Toți", count: crm.counts.all_count }, { value: "active", label: "Activi", count: crm.counts.active_count }, { value: "blocked", label: "Blocați", count: crm.counts.blocked_count }]} /></div>
    {notice ? <div role="status" className="mt-5 rounded-xl border border-emerald-300/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">{notice}</div> : null}
    <section className="mt-5"><ClientsList clients={crm.clients} loading={crm.loading} error={crm.error} hasSearch={Boolean(crm.search)} onRetry={() => void crm.refetch()} onOpen={setSelectedId} onClear={() => crm.setSearch("")} />{crm.total > crm.pageSize ? <div className="mt-3 flex items-center justify-between rounded-2xl border border-[#d9a441]/20 bg-white/[.025] px-4 py-3 backdrop-blur-xl"><p className="text-xs text-white/45">Pagina {crm.page + 1} din {pages}</p><div className="flex gap-2"><button type="button" disabled={crm.page === 0} onClick={() => crm.setPage(crm.page - 1)} className="grid size-9 cursor-pointer place-items-center rounded-lg border border-white/12 text-white/75 disabled:cursor-not-allowed disabled:opacity-35"><ChevronLeft className="size-4" /></button><button type="button" disabled={crm.page + 1 >= pages} onClick={() => crm.setPage(crm.page + 1)} className="grid size-9 cursor-pointer place-items-center rounded-lg border border-white/12 text-white/75 disabled:cursor-not-allowed disabled:opacity-35"><ChevronRight className="size-4" /></button></div></div> : null}</section>
  </div><ClientFormModal open={createOpen} onClose={() => setCreateOpen(false)} onSave={saveNew} />{selectedId ? <ClientPreviewPanel id={selectedId} onClose={() => setSelectedId(null)} getDetail={crm.getDetail} getWallet={crm.getWallet} /> : null}</div>;
}

function ClientsList({ clients, loading, error, hasSearch, onRetry, onOpen, onClear }: { clients: ClientListItem[]; loading: boolean; error: string | null; hasSearch: boolean; onRetry: () => void; onOpen: (id: string) => void; onClear: () => void }) {
  if (loading) return <div className="space-y-4">{Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-[84px] animate-pulse rounded-2xl border border-white/[.06] bg-white/[.035] backdrop-blur-xl" />)}</div>;
  if (error) return <Empty icon={<RefreshCw className="size-6" />} title={error} action="Încearcă din nou" onAction={onRetry} />;
  if (!clients.length) return <Empty icon={<Search className="size-6" />} title={hasSearch ? "Nu am găsit clienți care corespund căutării." : "Nu există clienți pentru acest filtru."} action={hasSearch ? "Șterge căutarea" : undefined} onAction={hasSearch ? onClear : undefined} />;
  return <div className="space-y-4">{clients.map((client) => <button key={client.id} type="button" onClick={() => onOpen(client.id)} className="group grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border border-[#d9a441]/30 bg-black/20 px-4 py-3 text-left shadow-[0_10px_28px_rgba(0,0,0,.14)] backdrop-blur-[22px] backdrop-saturate-150 transition-all duration-300 ease-out hover:-translate-y-1 hover:border-[#e7a52d]/65 hover:bg-black/15 hover:shadow-[0_16px_36px_rgba(0,0,0,.22),0_0_22px_rgba(217,164,65,.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e7a52d] md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"><div className="flex min-w-0 items-center gap-3"><ClientAvatar name={client.full_name} avatarUrl={client.avatar_url} /><div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{client.full_name || "Fără nume"}</p><p className="mt-0.5 truncate text-xs text-white/52">{client.phone}</p></div></div><div className="hidden items-center gap-5 md:flex"><span className="rounded-full border border-[#d9a441]/45 bg-[#d9a441]/[.08] px-3 py-1.5 text-xs font-bold text-[#efb349]">{client.loyalty_points}P</span><ClientStatusBadge status={client.status} /></div><div className="flex min-w-0 items-center justify-end gap-4"><div className="hidden text-right text-sm text-white/58 lg:block">{client.last_visit_at ? formatOraDate(client.last_visit_at) : "Fără vizite"}</div><span aria-label="Deschide rezumatul clientului" className="size-4 shrink-0 bg-white/35 transition group-hover:translate-x-1 group-hover:bg-[#e7a52d]" style={{ WebkitMask: "url(/assets/right-chevron.svg) center / contain no-repeat", mask: "url(/assets/right-chevron.svg) center / contain no-repeat" }} /></div></button>)}</div>;
}
function Empty({ icon, title, action, onAction }: { icon: React.ReactNode; title: string; action?: string; onAction?: () => void }) { return <div className="grid min-h-56 place-items-center p-6 text-center"><div className="text-white/35">{icon}</div><p className="mt-3 text-sm text-white/62">{title}</p>{action && onAction ? <button type="button" onClick={onAction} className="mt-4 cursor-pointer text-sm font-semibold text-[#e7a52d]">{action}</button> : null}</div>; }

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
      } catch { if (active) { setClient(null); setWallet(null); setError("Rezumatul nu a putut fi încărcat. Închide și încearcă din nou."); } } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [getDetail, getWallet, id]);

  return <Modal ariaLabel="Rezumat client" variant="drawer" onClose={onClose}>{loading ? <div className="grid min-h-80 place-items-center"><LoaderCircle className="size-7 animate-spin text-[#e7a52d]" /></div> : client ? <><div className="mt-2 flex items-center gap-4"><ClientAvatar name={client.full_name} avatarUrl={client.avatar_url} size="lg" /><div className="min-w-0"><h2 className="truncate text-2xl font-bold text-white">{client.full_name || "Fără nume"}</h2><p className="mt-1 text-sm text-white/55">{client.phone}</p></div></div><div className="mt-7 grid grid-cols-2 gap-3"><PreviewStat label="ORA Points" value={`${client.loyalty_points} P`} /><PreviewStat label="Sesiuni" value={String(client.total_sessions)} /><PreviewStat label="Timp disponibil" value={`${Math.floor((wallet?.prepaid_minutes ?? 0) / 60)}h ${(wallet?.prepaid_minutes ?? 0) % 60} min`} /><PreviewStat label="Timp total jucat" value={`${Math.floor(client.total_spent_seconds / 3600)}h ${Math.floor((client.total_spent_seconds % 3600) / 60)} min`} /><PreviewStat label="Ultima vizită" value={client.last_visit_at ? formatOraDate(client.last_visit_at) : "—"} /></div><Link href={`/clients/${id}`} onClick={onClose} className="mt-7 inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#d9a441]/55 bg-[#d9a441]/[.09] text-sm font-bold text-[#efb349] transition hover:bg-[#d9a441]/[.17] hover:shadow-[0_0_22px_rgba(217,164,65,.13)]">Vezi profilul complet<span aria-hidden="true" className="size-4 bg-current" style={{ WebkitMask: "url(/assets/right-chevron.svg) center / contain no-repeat", mask: "url(/assets/right-chevron.svg) center / contain no-repeat" }} /></Link></> : <p className="mt-10 text-center text-sm text-white/55">{error ?? "Clientul nu a fost găsit."}</p>}</Modal>;
}

function PreviewStat({ label, value }: { label: string; value: string }) { return <div className="rounded-2xl border border-[#d9a441]/20 bg-black/20 p-4 backdrop-blur-xl"><p className="text-xs text-white/45">{label}</p><p className="mt-2 truncate font-semibold text-white">{value}</p></div>; }
