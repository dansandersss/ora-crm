"use client";
import { useRef, useState } from "react";
import { LoaderCircle, UserRoundPlus } from "lucide-react";
import { validateClient } from "@/lib/clients/phone";
import type { ClientFormValues } from "@/lib/clients/types";
import { Modal } from "@/components/ui/Modal";
import "./ClientProfile.css";

export function ClientFormModal({ open, initialValues, onClose, onSave }: { open: boolean; initialValues?: ClientFormValues; onClose: () => void; onSave: (values: ClientFormValues) => Promise<void> }) {
  return open ? <ClientFormBody initialValues={initialValues} onClose={onClose} onSave={onSave} /> : null;
}
function ClientFormBody({ initialValues, onClose, onSave }: { initialValues?: ClientFormValues; onClose: () => void; onSave: (values: ClientFormValues) => Promise<void> }) {
  const [values, setValues] = useState<ClientFormValues>(initialValues ?? { fullName: "", phone: "" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    const errors = validateClient(values);
    if (errors.fullName || errors.phone) { setError(errors.fullName || errors.phone || null); return; }
    busy.current = true; setSaving(true); setError(null);
    try { await onSave(values); onClose(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Nu s-a putut salva clientul."); }
    finally { busy.current = false; setSaving(false); }
  };
  const control = "mt-2 h-12 w-full rounded-xl border border-[#d9a441]/35 bg-black/20 px-4 text-white outline-none transition focus:border-[#efb349] disabled:opacity-50";
  return <Modal titleId="client-form-title" size="lg" icon={<UserRoundPlus size={24}/>} busy={saving} onClose={onClose}>
    <form onSubmit={submit}>
      <div className="flex items-start justify-between gap-4"><div><h2 id="client-form-title" className="text-xl font-bold">{initialValues ? "Editează clientul" : "Client nou"}</h2><p className="mt-2 text-sm text-white/55">Numele și numărul de telefon al clientului.</p></div></div>
      <fieldset disabled={saving} className="mt-6 grid gap-4 sm:grid-cols-2"><label className="block text-sm text-white/65">Nume complet<input autoFocus required maxLength={120} autoComplete="name" value={values.fullName} onChange={e => setValues(v => ({ ...v, fullName: e.target.value }))} className={control} placeholder="Mihai Popescu" /></label><label className="block text-sm text-white/65">Număr de telefon<input required autoComplete="tel" type="tel" value={values.phone} onChange={e => setValues(v => ({ ...v, phone: e.target.value }))} className={control} placeholder="+373 60 000 000" /></label></fieldset>
      {error ? <p role="alert" className="mt-4 text-sm text-red-200">{error}</p> : null}
      <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={onClose} disabled={saving} className="cursor-pointer px-3 text-sm text-white/60">Anulează</button><button type="submit" disabled={saving} className="inline-flex cursor-pointer items-center rounded-xl bg-[#efb349] px-4 py-3 text-sm font-bold text-[#241604] disabled:opacity-50">{saving ? <><LoaderCircle className="mr-2 size-4 animate-spin" />Se salvează…</> : initialValues ? "Salvează" : "Creează client"}</button></div>
    </form>
  </Modal>;
}
