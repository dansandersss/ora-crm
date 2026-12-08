"use client";

import { useSharedClock } from "@/hooks/useSharedClock";
import Image from "next/image";
import { ClientAvatar } from "@/components/clients/ClientAvatar";
import { BorderTrace } from "@/components/ui/BorderTrace";
import { oraGlassStyle } from "@/lib/theme";
import { ArrowUpRight, CalendarClock, Film, Monitor, Plus, Users } from "lucide-react";
import { formatDuration, formatOraDate, formatOraTime } from "@/lib/dashboard/format";
import type { SessionParty, SessionRecord, SessionStation } from "@/lib/sessions/types";

type StationCardProps = {
  station: SessionStation;
  session?: SessionRecord;
  party?: SessionParty;
  onCreate: (station: SessionStation) => void;
  onManage: (session: SessionRecord) => void;
};

export function StationSessionCard({ station, session, party, onCreate, onManage }: StationCardProps) {
  const isPs5 = station.device_type === "ps5";
  const active = session?.status === "active" || session?.status === "paused";
  const reserved = session?.status === "scheduled";
  const unavailable = ["offline", "maintenance", "disabled", "occupied"].includes(station.availability);
  const status = session?.status === "paused" ? "În pauză" : active ? "În desfășurare" : reserved ? "Rezervată" : station.availability === "maintenance" ? "Mentenanță" : unavailable ? "Indisponibilă" : "Disponibilă";

  return <article data-motion="card" data-motion-key={`station:${station.device_id}`} style={oraGlassStyle} className={`session-station-card ${active ? "is-active" : ""}`}>
    <BorderTrace />
    <span aria-hidden="true" data-motion-detail="glint" className="ora-motion-glint" />
    <div className="session-cover">
      <Image src={isPs5 ? "/assets/session-ps5.webp" : "/assets/session-pc.webp"} data-motion-detail="media" alt="" fill loading="eager" sizes="(max-width: 767px) 100vw, (max-width: 1279px) 50vw, 400px" className="object-cover" />
      <span className="session-cover-shade" />
      <span className="session-platform">{isPs5 ? <Image src="/assets/playstation-icon.svg" alt="" width={16} height={16} /> : <Monitor size={16} />} {isPs5 ? "PLAYSTATION 5" : station.device_type.toUpperCase()}</span>
      <span className={`session-status ${active || reserved ? "is-gold" : ""}`}><i aria-hidden="true" />{status}</span>
    </div>
    <div className="session-card-body">
      <div className="session-card-heading"><div><p className="session-eyebrow">STAȚIE DE GAMING</p><h2>{station.name}</h2></div><span className="session-card-number" aria-hidden="true">{station.code}</span></div>
      {session ? <div className="session-player">
        <ClientAvatar className="session-avatar" size="sm" name={session.primary_user_name} avatarUrl={session.primary_user_avatar_url} />
        <div><p>{session.primary_user_name || "Client ORA"}</p><span>{session.participant_count > 1 ? <><Users size={12} />{session.participant_count} participanți</> : session.primary_user_phone || "Sesiune individuală"}</span></div>
      </div> : <p className="session-card-description">{unavailable ? "Stația nu este disponibilă pentru o sesiune nouă." : "Pregătită pentru următoarea rundă."}</p>}
      {party ? <p className="session-party-badge"><Users size={13} />Party · {party.members.length} jucători · {party.host_name || "ORA"}</p> : null}
      {session ? <div className="session-timing"><p><CalendarClock size={14} />{reserved ? `${formatOraDate(session.starts_at)} · ` : ""}{formatOraTime(session.starts_at)}{session.ends_at ? ` — ${formatOraTime(session.ends_at)}` : ""}</p>{active && session.ends_at ? session.status === "paused" ? <p className="session-remaining">Sesiune în pauză</p> : <RemainingTime endsAt={session.ends_at} /> : null}</div> : null}
      <button type="button" className={`session-card-action ${active ? "is-primary" : ""}`} disabled={!session && unavailable} onClick={() => session ? onManage(session) : onCreate(station)}>{session ? "Gestionează sesiunea" : "Începe o sesiune"}{session ? <ArrowUpRight size={16} /> : <Plus size={16} />}</button>
    </div>
  </article>;
}

function RemainingTime({ endsAt }: { endsAt: string }) {
  const now = useSharedClock();
  return <p className="session-remaining"><span>Timp rămas</span><strong>{now ? formatDuration(Math.max(0, Math.ceil((new Date(endsAt).getTime() - now) / 1000))) : "--:--:--"}</strong></p>;
}

export function MovieNightCard({ event, onSchedule }: { event?: SessionRecord; onSchedule: () => void }) {
  return <article data-motion="card" data-motion-key={`movie:${event?.record_id ?? "empty"}`} style={oraGlassStyle} className="session-station-card session-movie-card">
    <BorderTrace />
    <span aria-hidden="true" data-motion-detail="glint" className="ora-motion-glint" />
    <div className="session-movie-top"><span className="session-eyebrow">ORA · CINEMA</span><button type="button" onClick={onSchedule} aria-label="Programează noapte de film" className="session-small-add"><Plus size={16} /></button></div>
    <div className="session-movie-art" aria-hidden="true"><span className="session-film-orbit" /><Film data-motion-detail="icon" size={48} strokeWidth={1.25} /></div>
    <div className="session-card-body"><div className="session-card-heading"><h2>Noapte de film</h2><span className={`session-status ${event ? "is-gold" : ""}`}>{event ? "Programată" : "Fără eveniment"}</span></div>
      {event ? <><p className="session-movie-title">{event.title}</p><p className="session-movie-date"><CalendarClock size={14} />{formatOraDate(event.starts_at)} · {formatOraTime(event.starts_at)}</p>{event.description ? <p className="session-card-description line-clamp-2">{event.description}</p> : null}</> : <p className="session-card-description">Un film bun. O seară împreună.<br />Programează următorul eveniment ORA.</p>}
      <button type="button" onClick={onSchedule} className="session-card-action">{event ? "Programează altă seară" : "Programează o seară"}<ArrowUpRight size={16} /></button>
    </div>
  </article>;
}
