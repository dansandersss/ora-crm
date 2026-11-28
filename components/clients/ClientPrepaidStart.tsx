"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ClientWallet } from "@/lib/clients/types";
import type { SessionStation } from "@/lib/sessions/types";
import { Modal } from "@/components/ui/Modal";

export type PrepaidStartInput = { requestId: string; deviceId: string; minutes: number };
export function ClientPrepaidStart({ wallet, disabled, onStart }: { wallet: ClientWallet; disabled: boolean; onStart: (input: PrepaidStartInput) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  if (wallet.active_session) return null;
  return <><button type="button" disabled={disabled || wallet.prepaid_minutes < 1} onClick={() => setOpen(true)} className="client-start-button mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#efb349]/50 bg-[#efb349]/15 px-4 py-3 text-sm font-bold text-[#ffd58a] transition hover:bg-[#efb349]/25 disabled:cursor-not-allowed disabled:opacity-40"><Play className="size-4" />Pornește sesiunea</button>{wallet.prepaid_minutes < 1 ? <p className="mt-2 text-xs text-white/45">Adaugă timp preplătit pentru a porni o sesiune.</p> : null}{open ? <StartDialog available={wallet.prepaid_minutes} onClose={() => setOpen(false)} onStart={onStart} /> : null}</>;
}
function StartDialog({ available, onClose, onStart }: { available: number; onClose: () => void; onStart: (input: PrepaidStartInput) => Promise<void> }) {
  const supabase = useMemo(() => createClient(), []);
  const [stations, setStations] = useState<SessionStation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [deviceId, setDeviceId] = useState("");
  const [minutes, setMinutes] = useState(String(Math.min(available, 720)));
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const submitted = useRef<PrepaidStartInput | null>(null);
  useEffect(() => {
    let active = true;
    supabase.rpc("get_crm_session_stations").then(({ data, error: rpcError }) => {
      if (!active) return;
      if (rpcError) setLoadError("Stațiile nu au putut fi încărcate.");
      else { setStations((data ?? []) as SessionStation[]); setLoadError(null); }
      setLoading(false);
    });
    return () => { active = false; };
  }, [reload, supabase]);
  const usable = stations.filter(station => ["available", "reserved"].includes(station.availability));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    const duration = Number(minutes);
    if (!deviceId || !Number.isSafeInteger(duration) || duration < 1 || duration > Math.min(available,720)) { setError("Alege o stație și un număr valid de minute din soldul disponibil."); return; }
    busy.current = true; setSaving(true); setAttempted(true); setError(null);
    submitted.current ??= { requestId: crypto.randomUUID(), deviceId, minutes: duration };
    try { await onStart(submitted.current); onClose(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Sesiunea nu a putut fi pornită."); }
    finally { busy.current = false; setSaving(false); }
  };
  const control = "mt-2 w-full rounded-xl border border-white/15 bg-[#191817] p-3 text-white outline-none focus:border-[#efb349]";
  return <Modal titleId="prepaid-start-title" busy={saving} onClose={onClose}><form onSubmit={submit}>
    <h2 id="prepaid-start-title" className="text-xl font-bold">Pornește timpul disponibil</h2><p className="mt-2 text-sm text-white/60">Sold disponibil: <strong className="text-[#efb349]">{available} min</strong>. Minutele selectate se scad din sold și sesiunea începe imediat.</p>
    {loading ? <p role="status" className="mt-5 text-sm text-white/60">Se încarcă stațiile…</p> : loadError ? <div className="mt-5"><p role="alert" className="text-sm text-red-200">{loadError}</p><button type="button" onClick={() => { setLoading(true); setReload(value => value+1); }} className="mt-2 inline-flex cursor-pointer items-center gap-2 text-sm text-[#efb349]"><RefreshCw className="size-4" />Reîncearcă</button></div> : <fieldset disabled={saving || attempted} className="mt-5 space-y-4">
      <label className="block text-sm text-white/70">Stație<select required value={deviceId} onChange={event => setDeviceId(event.target.value)} className={control}><option value="">Alege o stație</option>{usable.map(station => <option key={station.device_id} value={station.device_id}>{station.name}{station.availability === "reserved" ? " · rezervare viitoare" : " · disponibilă"}</option>)}</select></label>
      {!usable.length ? <p className="text-sm text-white/55">Nu există stații disponibile momentan.</p> : null}
      <label className="block text-sm text-white/70">Minute de activat<input required type="number" min={1} max={Math.min(available,720)} step={1} value={minutes} onChange={event => setMinutes(event.target.value)} className={control} /></label>
    </fieldset>}
    <p className="mt-4 rounded-xl border border-[#d9a441]/20 bg-[#d9a441]/5 p-3 text-xs leading-5 text-white/55">Se folosește timpul preplătit. Nu se încasează o plată nouă. Disponibilitatea stației este verificată din nou la pornire.</p>
    {error ? <p role="alert" className="mt-4 text-sm text-red-200">{error}</p> : null}
    <div className="mt-6 flex justify-end gap-3"><button type="button" disabled={saving} onClick={onClose} className="cursor-pointer px-3 text-sm text-white/60">Anulează</button><button disabled={saving || loading || !!loadError || !usable.length} className="cursor-pointer rounded-xl bg-[#efb349] px-4 py-3 text-sm font-bold text-[#241604] disabled:opacity-40">{saving ? "Se pornește…" : attempted ? "Reîncearcă" : "Confirmă și pornește"}</button></div>
  </form></Modal>;
}
