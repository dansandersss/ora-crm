"use client";

import { Users, Crown, ArrowUpRight } from "lucide-react";
import { ClientAvatar } from "@/components/clients/ClientAvatar";
import { useSharedClock } from "@/hooks/useSharedClock";
import { formatDuration } from "@/lib/dashboard/format";
import { oraGlassStyle } from "@/lib/theme";
import type { SessionParty, SessionPartyMember, SessionRecord } from "@/lib/sessions/types";

function PartyPlayer({ member, onManage }: { member: SessionPartyMember; onManage?: () => void }) {
  const now = useSharedClock();
  const paused = member.session_status === "paused";
  const remaining = paused ? member.remaining_seconds : member.session_status === "active" && member.ends_at && now ? Math.max(0, Math.ceil((Date.parse(member.ends_at) - now) / 1000)) : 0;
  const label = member.membership_status === "invited" ? "Invitat" : paused ? "În pauză" : member.session_status === "scheduled" ? "Programată" : remaining > 0 ? "În joc" : "Încheiată";
  return <div className="party-player">
    <ClientAvatar name={member.name} avatarUrl={member.avatar_url} size="sm" />
    <div className="party-player-info"><strong>{member.name || "Client ORA"}{member.role === "host" ? <Crown size={12} aria-label="Gazdă" /> : null}</strong><span>{member.device_name || "Stație nealocată"} · {label}</span></div>
    <span className="party-player-time">{paused || remaining > 0 ? formatDuration(remaining) : "—"}</span>
    {onManage ? <button type="button" className="party-manage" onClick={onManage} aria-label={`Gestionează sesiunea pentru ${member.name || "client"}`}><ArrowUpRight size={16} /></button> : null}
  </div>;
}

export function PartySessions({ parties, records, error, onManage, onRefresh }: { parties: SessionParty[]; records: SessionRecord[]; error: string | null; onManage: (session: SessionRecord) => void; onRefresh: () => void }) {
  if (!parties.length && !error) return <p className="party-empty-hint"><Users size={14} />Party: deschide „Gestionează sesiunea” pentru a crea un grup și a adăuga jucători.</p>;
  return <section className="party-section" aria-labelledby="party-title">
    <div className="party-section-heading"><div><h2 id="party-title"><Users size={19} />Împreună la ORA</h2><p>Vezi cine joacă împreună și timpul fiecărei sesiuni.</p></div><span>{parties.length} {parties.length === 1 ? "grup" : "grupuri"}</span></div>
    {error ? <div role="alert" className="sessions-fetch-error"><p>{error}</p><button type="button" onClick={onRefresh}>Reîncearcă</button></div> : null}
    <div className="party-grid">{parties.map(party => <article key={party.party_id} style={oraGlassStyle} className="party-card">
      <header><div><span className="session-eyebrow">PARTY · {party.party_status === "active" ? "ÎN JOC" : "AȘTEAPTĂ PRIETENI"}</span><h3>Grupul lui {party.host_name || "Client ORA"}</h3></div><span className="party-count"><Users size={14} />{party.members.length}/{party.max_members}</span></header>
      <div className="party-code"><span>Cod de conectare</span><strong>{party.join_code}</strong></div>
      <div>{party.members.map(member => { const record = records.find(record => record.record_id === member.session_id); return <PartyPlayer key={member.id} member={member} onManage={record ? () => onManage(record) : undefined} />; })}</div>
      <p className="party-card-note">{party.members.every(member => member.session_id === party.host_session_id || member.shared_station_host_session_id === party.host_session_id) ? 'Stație comună · Fiecare client are timpul său alocat. Încheierea sesiunii gazdei oprește și timerele de pe această stație.' : 'Stații separate · Fiecare jucător folosește propriul timp. Încheierea sesiunii gazdei închide grupul, fără a opri sesiunile prietenilor.'}</p>
    </article>)}</div>
  </section>;
}
