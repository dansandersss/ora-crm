"use client";

import { useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, LoaderCircle, Mail, Save, ShieldCheck, SunMoon, UserRound } from "lucide-react";
import { saveEmployeeProfile } from "@/app/(dashboard)/profile/actions";
import { EmployeeAvatar } from "@/components/employees/EmployeeIdentity";
import { Modal } from "@/components/ui/Modal";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import { useBlockTransitions } from "@/hooks/useBlockTransitions";
import { avatarFormats, employeeAvatarUrl, MAX_AVATAR_BYTES, validateEmployeeDetails } from "@/lib/employees/profile";
import { getThemeSnapshot, oraGlassStyle, subscribeToTheme, type OraTheme } from "@/lib/theme";
import type { StaffProfile } from "@/lib/auth/types";
import { DashboardAtmosphere } from "./DashboardAtmosphere";
import { DashboardHeader } from "./DashboardHeader";
import "@/components/ui/Workspace.css";
import "@/components/employees/EmployeeProfile.css";

const roles = { owner: "Proprietar", admin: "Administrator", reception: "Recepție" };
const valuesFor = (profile: StaffProfile) => ({ firstName: profile.first_name, lastName: profile.last_name, phone: profile.phone ?? "" });

export function EmployeeProfile({ profile, email, initialTheme }: { profile: StaffProfile; email: string; initialTheme: OraTheme }) {
  const ref = useBlockTransitions<HTMLDivElement>({ viewport: true, lightweight: true });
  const router = useRouter();
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => initialTheme);
  const [values, setValues] = useState(()=>valuesFor(profile));
  const [saved, setSaved] = useState(()=>valuesFor(profile));
  const [version, setVersion] = useState(profile.updated_at);
  const [photoVersion, setPhotoVersion] = useState<string | null>(profile.avatar_path ? profile.updated_at : null);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState<"upload" | "remove" | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const writing = useRef(false);
  const busy = saving || photoBusy !== null;
  const name = `${saved.firstName} ${saved.lastName}`.trim();
  const dirty = values.firstName !== saved.firstName || values.lastName !== saved.lastName || values.phone !== saved.phone;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (writing.current) return;
    const validationError = validateEmployeeDetails(values);
    if (validationError) { setError(validationError); return; }
    writing.current = true; setSaving(true); setError(null); setNotice(null);
    try {
      const result = await saveEmployeeProfile({ ...values, updatedAt: version });
      if (!result.data) throw new Error(result.error || "Profilul nu a putut fi salvat.");
      const next = valuesFor({ ...profile, ...result.data });
      setValues(next); setSaved(next); setVersion(result.data.updated_at);
      if (photoVersion) setPhotoVersion(result.data.updated_at);
      setNotice("Datele profilului au fost salvate.");
      router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Profilul nu a putut fi salvat. Încearcă din nou."); }
    finally { writing.current = false; setSaving(false); }
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || writing.current) return;
    if (!avatarFormats.includes(file.type) || !file.size || file.size > MAX_AVATAR_BYTES) { setError("Alege o imagine JPG, PNG sau WebP de maximum 5 MB."); return; }
    writing.current = true; setPhotoBusy("upload"); setError(null); setNotice(null);
    try {
      const form = new FormData(); form.set("photo", file); form.set("updatedAt", version);
      const response = await fetch("/api/staff/avatar", { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Fotografia nu a putut fi salvată.");
      setVersion(result.updatedAt); setPhotoVersion(result.updatedAt);
      setNotice("Fotografia de profil a fost actualizată."); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Fotografia nu a putut fi încărcată. Încearcă din nou."); }
    finally { writing.current = false; setPhotoBusy(null); }
  }

  async function removePhoto() {
    if (writing.current) return;
    writing.current = true; setPhotoBusy("remove"); setError(null); setNotice(null);
    try {
      const response = await fetch(`/api/staff/avatar?version=${encodeURIComponent(version)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Fotografia nu a putut fi eliminată.");
      setVersion(result.updatedAt); setPhotoVersion(null); setRemoveOpen(false);
      setNotice("Fotografia a fost eliminată. Profilul afișează acum inițialele tale."); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Fotografia nu a putut fi eliminată."); }
    finally { writing.current = false; setPhotoBusy(null); }
  }

  return <div ref={ref} className="employee-page" data-theme={theme} data-motion-ready="true">
    <DashboardAtmosphere/>
    <div className="employee-workspace">
      <div className="employee-heading" data-motion="heading" data-motion-key="employee-heading"><DashboardHeader title={{before:"Profilul ",accent:"meu"}} subtitle="Datele tale, preferințele tale. Totul într-un singur loc." employeeName={name} initialTheme={initialTheme}/></div>
      {notice?<p role="status" className="employee-notice"><Check size={16}/>{notice}</p>:null}
      {error?<p role="alert" className="employee-error">{error}</p>:null}
      <div className="employee-layout">
        <div className="employee-main">
          <form className="employee-panel" style={oraGlassStyle} onSubmit={save} data-motion="card" data-motion-key="employee-details" aria-labelledby="employee-details-title">
            <div className="employee-section-title"><span><UserRound size={19}/></span><div><h2 id="employee-details-title">Informații <em>personale</em></h2><p>Datele folosite de echipa ORA.</p></div></div>
            <fieldset disabled={busy} className="employee-fields">
              <label>Prenume<input autoComplete="given-name" name="firstName" required maxLength={80} value={values.firstName} onChange={event=>setValues(current=>({...current,firstName:event.target.value}))}/></label>
              <label>Nume<input autoComplete="family-name" name="lastName" required maxLength={80} value={values.lastName} onChange={event=>setValues(current=>({...current,lastName:event.target.value}))}/></label>
              <label className="employee-field-wide">Număr de telefon <span>opțional</span><input autoComplete="tel" type="tel" name="phone" maxLength={32} placeholder="+373 …" value={values.phone} onChange={event=>setValues(current=>({...current,phone:event.target.value}))}/></label>
              <label className="employee-field-wide">Adresă de email<div className="employee-email-field"><Mail size={16}/><input type="email" value={email} readOnly aria-describedby="employee-email-help"/><span title="Email verificat"><ShieldCheck size={16}/></span></div><small id="employee-email-help">Adresa verificată folosită pentru autentificare.</small></label>
            </fieldset>
            <div className="employee-save-row"><p>{dirty?"Ai modificări nesalvate.":"Datele profilului sunt actualizate."}</p><button className="employee-primary" type="submit" disabled={busy || !dirty}>{saving?<LoaderCircle size={16} className="animate-spin"/>:<Save size={16}/>} {saving?"Se salvează…":"Salvează modificările"}</button></div>
          </form>
          <section className="employee-panel" style={oraGlassStyle} data-motion="card" data-motion-key="employee-access" aria-labelledby="employee-access-title"><div className="employee-section-title"><span><ShieldCheck size={19}/></span><div><h2 id="employee-access-title">Contul <em>tău</em></h2><p>Informații despre accesul în echipa ORA.</p></div></div><dl className="employee-account-details"><div><dt>Rol în echipă</dt><dd>{roles[profile.role]}</dd></div><div><dt>Statut</dt><dd className="employee-active"><span/>Activ</dd></div><div><dt>Membru din</dt><dd>{new Intl.DateTimeFormat("ro-RO",{timeZone:"Europe/Chisinau",day:"numeric",month:"long",year:"numeric"}).format(new Date(profile.created_at))}</dd></div></dl><p className="employee-account-note">Pentru schimbarea adresei de email sau a accesului, contactează administratorul ORA.</p></section>
        </div>
        <aside className="employee-side" aria-label="Fotografie și preferințe">
          <section className="employee-panel employee-photo-card" style={oraGlassStyle} data-motion="card" data-motion-key="employee-photo"><h2>Fotografia <em>ta</em></h2><p>Așa te vede echipa în aplicație.</p><div className="employee-photo"><EmployeeAvatar name={name} size={112} src={employeeAvatarUrl(photoVersion)}/><button type="button" className="employee-photo-badge" aria-label="Schimbă fotografia de profil" title="Schimbă fotografia de profil" disabled={busy} onClick={()=>fileInput.current?.click()}>{photoBusy==="upload"?<LoaderCircle size={16} className="animate-spin" aria-hidden="true"/>:<Camera size={16} aria-hidden="true"/>}</button></div><strong>{name}</strong><span className="employee-role">{roles[profile.role]}</span><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Alege fotografia de profil" className="sr-only" disabled={busy} onChange={upload}/><button type="button" className="employee-photo-button" disabled={busy} onClick={()=>fileInput.current?.click()}>{photoBusy==="upload"?<LoaderCircle size={16} className="animate-spin"/>:<Camera size={16}/>} {photoBusy==="upload"?"Se încarcă…":"Schimbă fotografia"}</button>{photoVersion?<button type="button" className="employee-remove" disabled={busy} onClick={()=>{setError(null);setRemoveOpen(true);}}>Elimină fotografia</button>:null}<small>JPG, PNG sau WebP · maximum 5 MB.<br/>Alege o fotografie cu fața în centru.</small></section>
          <section className="employee-panel" style={oraGlassStyle} data-motion="card" data-motion-key="employee-preferences"><div className="employee-section-title"><span><SunMoon size={19}/></span><div><h2>Preferințe</h2><p>Un spațiu de lucru pe gustul tău.</p></div></div><div className="employee-theme-row"><div><strong>Aspectul aplicației</strong><p>{theme==="dark"?"Mod de noapte":"Mod de zi"}</p></div><ThemeSwitch initialTheme={initialTheme}/></div><p className="employee-account-note">Preferința de aspect se păstrează în acest browser.</p></section>
        </aside>
      </div>
    </div>
    {removeOpen?<Modal titleId="employee-remove-photo-title" busy={busy} onClose={()=>setRemoveOpen(false)} icon={<Camera size={23}/>}><h2 id="employee-remove-photo-title">Elimini fotografia?</h2><p className="employee-modal-copy">Profilul va afișa inițialele tale. Poți încărca o altă fotografie oricând.</p>{error?<p role="alert" className="employee-error">{error}</p>:null}<div className="employee-confirm-actions"><button type="button" disabled={busy} onClick={()=>setRemoveOpen(false)}>Anulează</button><button type="button" className="employee-primary" disabled={busy} onClick={()=>void removePhoto()}>{photoBusy==="remove"?"Se elimină…":"Elimină fotografia"}</button></div></Modal>:null}
  </div>;
}
