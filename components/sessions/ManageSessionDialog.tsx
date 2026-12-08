"use client";

import {useRef, useState} from "react";
import {Copy, Crown, Users, UserPlus, X} from "lucide-react";
import {Modal} from "@/components/ui/Modal";
import {PrepaidPartyMemberForm} from "./PrepaidPartyMemberForm";
import {ClientAvatar} from "@/components/clients/ClientAvatar";
import {formatOraDate, formatOraTime} from "@/lib/dashboard/format";
import type {AddPrepaidPartyMember, PrepaidPartyCustomer, PartyAction, SessionParty, SessionRecord} from "@/lib/sessions/types";

const errors: Record<string, string> = {
 PARTY_FULL: "Grupul este complet.", PLAYER_ALREADY_IN_PARTY: "Jucătorul este deja într-un alt grup.",
 PARTICIPANT_SESSION_REQUIRED: "Jucătorul trebuie să aibă o sesiune activă pe propria stație.",
 SESSION_NOT_PARTY_ELIGIBLE: "Party este disponibil doar pentru sesiuni active sau în pauză.",
 PARTY_CLOSED: "Grupul nu mai este activ. Reîncarcă datele.", PARTY_NOT_FOUND: "Grupul nu mai este disponibil. Reîncarcă datele.",
 CANNOT_REMOVE_PARTY_HOST: "Gazda nu poate fi eliminată. Poți închide grupul separat.",
 CRM_ACCESS_DENIED: "Nu ai acces la administrarea grupului.",
};
function errorMessage(reason: unknown) {
 const message = reason && typeof reason === "object" && "message" in reason ? String(reason.message) : "";
 return Object.entries(errors).find(([code]) => message.includes(code))?.[1] ?? "Acțiunea nu a putut fi confirmată. Reîncarcă datele și încearcă din nou.";
}

type Props = {searchPrepaidCustomers: (search: string) => Promise<PrepaidPartyCustomer[]>; onAddPrepaid: (input: AddPrepaidPartyMember) => Promise<void>; session: SessionRecord | null; party?: SessionParty; records: SessionRecord[]; parties: SessionParty[]; partyError: string | null; onRefresh: () => Promise<void>; onPartyAction: (input: PartyAction) => Promise<void>; onClose: () => void; onFinish: (cancel: boolean) => Promise<void>};

export function ManageSessionDialog({searchPrepaidCustomers, onAddPrepaid, session, party, records, parties, partyError, onRefresh, onPartyAction, onClose, onFinish}: Props) {
 const [saving, setSaving] = useState(false);
 const busy = useRef(false);
 const [failure, setFailure] = useState<string | null>(null);
 const [notice, setNotice] = useState('');
 const [selected, setSelected] = useState('');
 const [confirmClose, setConfirmClose] = useState(false);
 const [removeId, setRemoveId] = useState<string | null>(null);
 if (!session) return null;
 const active = session.status === 'active' || session.status === 'paused';
 const candidates = records.filter(record => record.record_kind === 'gaming' && ['active','paused'].includes(record.status) && record.record_id !== session.record_id && record.primary_user_id && !parties.some(group => group.members.some(member => member.user_id === record.primary_user_id)));
 const run = async (action: () => Promise<void>, message = '') => {
  if (busy.current) return;
  busy.current = true; setSaving(true); setFailure(null); setNotice('');
  try {await action(); setSelected(''); setConfirmClose(false); setRemoveId(null); setNotice(message);} catch (reason) {setFailure(errorMessage(reason));} finally {busy.current = false; setSaving(false);}
 };
 const copy = async () => {try {await navigator.clipboard.writeText(party!.join_code); setNotice('Cod copiat.');} catch {setNotice('Selectează codul de mai sus pentru a-l copia.');}};
 return <Modal titleId="manage-session-title" busy={saving} onClose={onClose} size="md" icon={<Users size={23}/>}><section className="manage-session">
  <p className="session-eyebrow">{session.status === 'scheduled' ? 'SESIUNE PROGRAMATĂ' : 'GESTIONEAZĂ SESIUNEA'}</p>
  <h2 id="manage-session-title">{session.device_name}</h2>
  <div className="manage-session-summary"><ClientAvatar size="sm" name={session.primary_user_name} avatarUrl={session.primary_user_avatar_url}/><div><strong>{session.primary_user_name || 'Client ORA'}</strong><p>{formatOraDate(session.starts_at)} · {formatOraTime(session.starts_at)}{session.ends_at ? ` – ${formatOraTime(session.ends_at)}` : ''}</p></div></div>
  <section className="manage-party" aria-labelledby="manage-party-title">
   <h3 id="manage-party-title"><Users size={18}/>Party mode</h3>
   {partyError ? <div role="alert"><p>{partyError}</p><button className="manage-party-link" disabled={saving} onClick={() => void run(onRefresh)}>Reîncarcă grupurile</button></div> : !party ? <>
    <p>Creează grupul, apoi adaugă prietenii pe stația gazdei folosind timpul lor disponibil.</p>
    <button type="button" className="manage-party-primary" disabled={saving || !active} onClick={() => void run(() => onPartyAction({action:'create'}),'Party mode a fost pornit. Adaugă un client cu timp disponibil.')}><UserPlus size={17}/>{saving ? 'Se salvează…' : 'Pornește Party mode'}</button>
    {!active ? <p>Disponibil după pornirea sesiunii.</p> : null}
   </> : <>
    <div className="party-code"><span>Cod de conectare</span><strong>{party.join_code}</strong><button type="button" className="party-manage" aria-label="Copiază codul Party" onClick={() => void copy()}><Copy size={15}/></button></div>
    <p>{party.members.length}/{party.max_members} jucători · Gazdă: {party.host_name || 'Client ORA'}</p>
    <div>{party.members.map(member => <div key={member.id} className="party-player"><ClientAvatar size="sm" name={member.name} avatarUrl={member.avatar_url}/><div className="party-player-info"><strong>{member.name || 'Client ORA'}{member.role === 'host' ? <Crown size={12} aria-label="Gazdă"/> : null}</strong><span>{member.device_name || 'Stație nealocată'}</span></div>{member.role !== 'host' ? removeId === member.id ? <button className="manage-party-link" disabled={saving} onClick={() => void run(() => onPartyAction({action:'remove',memberId:member.id}),'Jucător eliminat din grup. Sesiunea lui continuă.')}>Confirmă eliminarea</button> : <button type="button" disabled={saving} className="party-manage" aria-label={`Elimină ${member.name || 'jucătorul'} din Party`} onClick={() => setRemoveId(member.id)}><X size={15}/></button> : null}</div>)}</div>
    {party.members.length < party.max_members ? <PrepaidPartyMemberForm hostSessionId={party.host_session_id} hostEndsAt={records.find(record => record.record_id === party.host_session_id)?.ends_at ?? session.ends_at} stationName={records.find(record => record.record_id === party.host_session_id)?.device_name ?? session.device_name} disabled={saving} searchCustomers={searchPrepaidCustomers} onAdd={onAddPrepaid} onBusyChange={(value) => {busy.current=value;setSaving(value);}} onSaved={() => setNotice('Client adăugat pe stația gazdei. Timerul lui este vizibil și în aplicație.')} /> : null}
    {party.members.length < party.max_members ? <details className="manage-party-existing"><summary>Sau conectează o sesiune deja pornită</summary><div className="manage-party-add"><label htmlFor="party-player-select">Adaugă un jucător cu sesiune activă</label><div><select id="party-player-select" value={selected} disabled={saving || !candidates.length} onChange={event => setSelected(event.target.value)}><option value="">{candidates.length ? 'Alege jucătorul și stația' : 'Nicio altă sesiune disponibilă'}</option>{candidates.map(record => <option key={record.record_id} value={record.record_id}>{record.primary_user_name || 'Client ORA'} · {record.device_name}</option>)}</select><button type="button" className="manage-party-primary" disabled={saving || !candidates.some(record => record.record_id === selected)} onClick={() => void run(() => onPartyAction({action:'add',memberSessionId:selected}),'Jucător adăugat în Party.')}>Adaugă</button></div><p>Pornește mai întâi sesiunea prietenului pe o stație disponibilă. Nu se cumpără și nu se scade timp prin adăugarea în grup.</p></div></details> : <p>Grupul este complet.</p>}
    {confirmClose ? <div className="manage-party-confirm"><p>Închizi doar grupul Party. Toate sesiunile și timerele continuă.</p><button className="manage-party-link" disabled={saving} onClick={() => void run(() => onPartyAction({action:'close'}),'Grupul Party a fost închis. Sesiunile continuă.')}>Confirmă închiderea grupului</button><button className="manage-party-link" disabled={saving} onClick={() => setConfirmClose(false)}>Renunță</button></div> : <button className="manage-party-link" disabled={saving} onClick={() => setConfirmClose(true)}>Închide doar grupul Party</button>}
   </>}
  </section>
  {notice ? <p role="status" className="manage-session-notice">{notice}</p> : null}
  {failure ? <p role="alert" className="manage-session-failure">{failure}</p> : null}
  <div className="manage-session-finish"><p>Acțiunile de mai jos opresc sesiunea clientului {session.primary_user_name || 'ORA'} de la {session.device_name}.{party?.host_session_id === session.record_id ? ' Fiind sesiunea gazdei, se închide și grupul Party.' : ''}</p><div><button type="button" disabled={saving} onClick={() => void run(() => onFinish(true))}>Anulează sesiunea</button><button type="button" disabled={saving} onClick={() => void run(() => onFinish(false))}>Încheie sesiunea</button></div></div>
 </section></Modal>;
}
