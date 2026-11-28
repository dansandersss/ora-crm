"use client";

import { useRef, useState } from "react";
import { Clock3, History, ReceiptText } from "lucide-react";
import { Accordion } from "@/components/ui/Accordion";
import { oraGlassStyle } from "@/lib/theme";
import { sessionTimePrice } from "@/lib/clients/pricing";
import { ClientPrepaidStart, type PrepaidStartInput } from "./ClientPrepaidStart";
import { Modal } from "@/components/ui/Modal";
import type { AdjustmentInput, ClientDetail, ClientWallet } from "@/lib/clients/types";

type Props = {
  client: ClientDetail;
  wallet: ClientWallet | null;
  onStart: (input: PrepaidStartInput) => Promise<void>;
  onAdjust: (input: AdjustmentInput) => Promise<{ session_id: string | null; duplicate: boolean }>;
};
type Draft = { kind: AdjustmentInput["kind"]; amount: string; price: string; reason: string; requestId: string };
const field = "mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-white outline-none focus:border-[#efb349]";

export function ClientBalanceActions({ client, wallet, onAdjust, onStart }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [isCustom, setIsCustom] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const busy = useRef(false);
  // Keep the exact payload on uncertain network failures; retries reuse its ID.
  const submitted = useRef<AdjustmentInput | null>(null);
  const disabled = client.status !== "active" || saving;
  const open = (kind: Draft["kind"], amount = "", price = "0", custom = false) => {
    setIsCustom(custom);
    setDialogOpen(custom || kind === "redeem");
    submitted.current = null;
    setAttempted(false);
    setError(null);
    setNotice(null);
    setDraft({ kind, amount, price, reason: kind === "points" ? "Ajustare ORA Points" : kind === "redeem" ? "Utilizare timp preplătit" : "Adăugare timp", requestId: crypto.randomUUID() });
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft || busy.current) return;
    const amount = Number(draft.amount);
    const amountMdl = draft.kind === "time" ? sessionTimePrice(amount) : 0;
    if (!Number.isSafeInteger(amount) || amount === 0 || Math.abs(amount) > 100000 || (draft.kind !== "points" && (amount < 1 || amount > 720)) || !Number.isFinite(amountMdl) || amountMdl < 0 || amountMdl > 100000 || Math.abs(amountMdl * 100 - Math.round(amountMdl * 100)) > 0.000001 || !draft.reason.trim()) {
      setError(draft.kind === "points" ? "Introdu un număr întreg de puncte diferit de zero (maximum 100.000) și un motiv." : "Introdu între 1 și 720 minute, o sumă validă în MDL și un motiv.");
      return;
    }
    busy.current = true;
    setSaving(true);
    setError(null);
    setAttempted(true);
    submitted.current ??= { requestId: draft.requestId, kind: draft.kind, amount, amountMdl, reason: draft.reason };
    try {
      const result = await onAdjust(submitted.current);
      setNotice(draft.kind === "points" ? "Punctele au fost actualizate." : result.session_id ? "Sesiunea a fost prelungită." : "Timpul a fost adăugat în soldul preplătit.");
      setDraft(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Operațiunea nu a putut fi finalizată.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const change = (key: "amount" | "price" | "reason", value: string) => {
    if (!draft || submitted.current) return;
    setDraft({ ...draft, [key]: value });
  };
  return <>
    <Group title="Adaugă timp">
      <Tile disabled={disabled} active={draft?.kind === "time" && draft.amount === "30"} onClick={() => open("time", "30", "25")}>+30 Minute<span className="mt-1 text-white/50">25 MDL</span></Tile>
      <Tile disabled={disabled} active={draft?.kind === "time" && draft.amount === "60"} onClick={() => open("time", "60", "45")}>+1 Oră<span className="mt-1">45 MDL</span></Tile>
      <Tile disabled={disabled} onClick={() => open("time", "", "0", true)}>Custom</Tile>
    </Group>
    <Group title="ORA Points">
      <Tile disabled={disabled} active={draft?.kind === "points" && draft.amount === "10"} onClick={() => open("points", "10")}>+10 P</Tile>
      <Tile disabled={disabled} active={draft?.kind === "points" && draft.amount === "50"} onClick={() => open("points", "50")}>+50 P</Tile>
      <Tile active={draft?.kind === "points" && draft.amount === "-10"} disabled={disabled || client.loyalty_points < 10} danger onClick={() => open("points", "-10")}>-10 P</Tile>
      <Tile disabled={disabled} onClick={() => open("points", "", "0", true)}>Custom</Tile>
    </Group>

    {draft && !dialogOpen ? <div className="client-notice mt-5 rounded-xl border border-[#d9a441]/30 bg-[#d9a441]/5 p-3"><p className="text-sm text-white/75">Selectat: <strong className="text-[#efb349]">{Number(draft.amount) > 0 ? "+" : ""}{draft.amount} {draft.kind === "points" ? "P" : "min"}</strong>{draft.kind === "time" ? ` · ${sessionTimePrice(Number(draft.amount))} MDL` : ""}</p><button type="button" disabled={disabled} onClick={() => setDialogOpen(true)} className="mt-3 w-full cursor-pointer rounded-xl bg-[#efb349] py-2.5 text-sm font-bold text-[#241604] transition hover:brightness-110">Confirmă</button></div> : null}
    <Accordion ariaLabel="Detalii timp, prețuri și ajustări" items={[
      { id: "time", title: "Timp disponibil", icon: <Clock3 size={17} />, meta: `${wallet?.prepaid_minutes ?? 0} min`, children: <>
    <div style={oraGlassStyle} className="client-wallet client-glass-inset mt-4 rounded-xl border border-[#d9a441]/20 bg-black/15 p-3 text-sm">
      <p className="text-white/60">Timp preplătit <strong className="float-right text-[#efb349]"><span key={wallet?.prepaid_minutes} className="client-value">{wallet?.prepaid_minutes ?? 0} min</span></strong></p>
      <p className="mt-2 text-xs leading-5 text-white/50">{wallet?.active_session ? `Sesiune ${wallet.active_session.status === "paused" ? "în pauză" : "activă"}: ${wallet.active_session.device_name}. Timpul adăugat prelungește această sesiune.` : "Fără sesiune activă. Timpul adăugat rămâne în soldul clientului."}</p>
      {wallet?.active_session && wallet.prepaid_minutes > 0 ? <button disabled={disabled} onClick={() => open("redeem", String(Math.min(wallet.prepaid_minutes, 720)))} className="mt-3 cursor-pointer text-xs font-semibold text-[#efb349] disabled:opacity-40">Folosește timpul preplătit</button> : null}
    </div>
    {wallet ? <ClientPrepaidStart wallet={wallet} disabled={disabled} onStart={onStart} /> : null}

      </> },
      { id: "prices", title: "Lista de prețuri", icon: <ReceiptText size={17} />, meta: "MDL", children: <>
        <div className="client-price-list">{[30,60,90,120,180,240].map(minutes => <p key={minutes}><span>{minutes} min</span><strong>{sessionTimePrice(minutes)} MDL</strong></p>)}</div>
        <p className="client-price-note">Toate stațiile · 45 MDL/oră. Fracțiunile se rotunjesc la următoarea jumătate de oră.</p>
      </> },
      { id: "adjustments", title: "Istoric ajustări", icon: <History size={17} />, meta: wallet?.adjustments.length ?? 0, children: wallet?.adjustments.length ? <ul className="client-adjustment-list">{wallet.adjustments.map(a => <li key={a.id}>
        <strong>{a.kind === "points" ? `${a.amount > 0 ? "+" : ""}${a.amount} P` : `${a.kind === "redeem" ? "Utilizat" : "+"} ${a.amount} min`} {a.amount_mdl > 0 ? `· ${a.amount_mdl} MDL` : ""}</strong>
        <p>{a.reason}</p><time dateTime={a.created_at}>{new Date(a.created_at).toLocaleString("ro-RO", { timeZone: "Europe/Chisinau" })}</time>
      </li>)}</ul> : <p>Nu există ajustări înregistrate.</p> },
    ]} />
    {client.status !== "active" ? <p className="mt-3 text-xs text-red-200">Deblochează contul pentru a modifica timpul sau punctele.</p> : null}
    {notice ? <p role="status" className="client-notice mt-4 rounded-xl border border-[#d9a441]/25 bg-[#d9a441]/10 p-3 text-sm text-[#efb349]">{notice}</p> : null}
    {draft && dialogOpen ? <Modal titleId="adjustment-title" busy={saving} onClose={() => setDraft(null)}><form onSubmit={submit}>
      <h2 id="adjustment-title" className="text-xl font-bold text-white">{draft.kind === "points" ? "Ajustează ORA Points" : draft.kind === "redeem" ? "Folosește timpul preplătit" : "Adaugă timp"}</h2>
      <p className="mt-2 text-sm text-white/60">{client.full_name || client.phone} · {draft.kind === "points" ? `Sold: ${client.loyalty_points} P` : `Sold preplătit: ${wallet?.prepaid_minutes ?? 0} min`}</p>
      {isCustom ? <fieldset disabled={saving || attempted} className="mt-5 space-y-4 disabled:opacity-60">
        <label className="block text-sm text-white/70">{draft.kind === "points" ? "Puncte (+ adaugă / − scade)" : "Minute"}<input autoFocus required type="number" step="1" min={draft.kind === "points" ? -100000 : 1} max={draft.kind === "points" ? 100000 : 720} value={draft.amount} onChange={e => change("amount", e.target.value)} className={field} /></label>
        {draft.kind === "time" ? <p className="rounded-xl border border-[#d9a441]/25 bg-[#d9a441]/10 p-3 text-sm text-[#efb349]">Preț: {sessionTimePrice(Number(draft.amount))} MDL</p> : null}
        <label className="block text-sm text-white/70">Motiv<input required maxLength={300} value={draft.reason} onChange={e => change("reason", e.target.value)} className={field} /></label>
      </fieldset> : <div className="client-glass-inset mt-5 rounded-2xl p-5 text-center"><p className="text-3xl font-bold text-[#efb349]">{Number(draft.amount)>0 ? "+" : ""}{draft.amount} {draft.kind === "points" ? "P" : "min"}</p>{draft.kind === "time" ? <p className="mt-2 text-lg text-white/80">{sessionTimePrice(Number(draft.amount))} MDL</p> : null}<p className="mt-3 text-sm text-white/55">Confirmi această modificare pentru {client.full_name || client.phone}?</p></div>}
      {draft.kind !== "points" ? <p className="mt-4 text-xs leading-5 text-white/50">{wallet?.active_session ? "Minutele vor prelungi sesiunea activă. Rezervările existente sunt verificate la salvare." : "Minutele vor fi adăugate în soldul preplătit."}</p> : null}
      {error ? <p role="alert" className="mt-4 text-sm text-red-200">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-3"><button type="button" disabled={saving} onClick={() => setDraft(null)} className="cursor-pointer px-3 text-sm text-white/60 disabled:opacity-40">Închide</button><button type="submit" disabled={saving} className="cursor-pointer rounded-xl bg-[#efb349] px-5 py-2.5 text-sm font-bold text-[#241604] disabled:opacity-50">{saving ? "Se salvează…" : attempted ? "Reîncearcă" : "Confirmă"}</button></div>
    </form></Modal> : null}
  </>;
}
function Group({ title, children }: { title: string; children: React.ReactNode }) { return <section className="client-action-group mt-6"><h3 className="text-sm font-semibold text-white/70">{title}</h3><div className="mt-3 grid auto-cols-fr grid-flow-col gap-2">{children}</div></section>; }
function Tile({ children, active, danger, disabled, onClick }: { children: React.ReactNode; active?: boolean; danger?: boolean; disabled?: boolean; onClick: () => void }) { return <button type="button" aria-pressed={Boolean(active)} disabled={disabled} onClick={onClick} style={oraGlassStyle} data-danger={danger || undefined} className={`client-action-tile flex min-h-[82px] cursor-pointer flex-col items-center justify-center rounded-xl border px-1 text-[11px] font-semibold transition duration-200 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0 ${active ? "border-[#efb349]/90 bg-[#d9a441]/20 text-[#ffd68a] shadow-[0_0_20px_rgba(217,164,65,.1)]" : danger ? "border-white/10 bg-white/5 text-red-300" : "border-white/10 bg-white/5 text-[#efb349] hover:border-[#d9a441]/55"}`}>{children}</button>; }
