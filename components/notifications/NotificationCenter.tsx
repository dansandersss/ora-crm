"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Bell, BellRing, CalendarClock, CheckCheck, CircleCheck, Clock3, History, LoaderCircle, Pause, Play, RefreshCw, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Modal } from "@/components/ui/Modal";
import "./NotificationCenter.css";

type Notification = { id: string; kind: string; title: string; body: string; href: string; created_at: string };
type Center = { unread: number; open: () => void };
const Context = createContext<Center | null>(null);
const time = (value: string) => new Intl.DateTimeFormat("ro-RO", { day:"2-digit", month:"short", hour:"2-digit", minute:"2-digit", timeZone:"Europe/Chisinau" }).format(new Date(value));
function EventIcon({ kind }: { kind: string }) {
  const Icon = kind === "started" ? Play : kind === "scheduled" ? CalendarClock : kind === "paused" ? Pause : kind === "completed" ? CircleCheck : kind === "extended" || kind === "extension_request" ? Clock3 : Bell;
  return <Icon size={19} aria-hidden="true"/>;
}

export function NotificationBell({ className = "" }: { className?: string }) {
  const center = useContext(Context);
  if (!center) return null;
  return <button type="button" className={`ora-notification-bell ${className}`} aria-label={`Notificări${center.unread ? `, ${center.unread} necitite` : ""}`} aria-haspopup="dialog" onClick={center.open}><Bell size={19}/>{center.unread > 0 ? <span key={center.unread} className="ora-notification-count">{center.unread > 99 ? "99+" : center.unread}</span> : null}</button>;
}

export function NotificationProvider({ staffId, children }: { staffId: string; children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<Notification[]>([]);
  const [testNotification, setTestNotification] = useState<Notification | null>(null);
  const [read, setRead] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [writeError, setWriteError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [live, setLive] = useState(false);
  const [toast, setToast] = useState<Notification | null>(null);
  const seen = useRef<Set<string>>(new Set());
  const initialized = useRef(false);
  const refreshRef = useRef<() => void>(() => {});
  const allItems = testNotification ? [testNotification, ...items] : items;
  const unread = allItems.filter(item => !read.has(item.id)).length;

  useEffect(() => {
    let active = true;
    let inFlight = false;
    let queued = false;
    let debounce: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      if (inFlight) { queued = true; return; }
      inFlight = true;
      try {
        const result = await supabase.from("crm_notifications").select("id,kind,title,body,href,created_at").order("created_at", { ascending:false }).order("id").limit(100);
        if (result.error) throw result.error;
        const next = (result.data ?? []) as Notification[];
        const receipts = next.length ? await supabase.from("crm_notification_reads").select("notification_id").eq("staff_id", staffId).in("notification_id", next.map(item => item.id)) : { data:[], error:null };
        if (receipts.error) throw receipts.error;
        if (!active) return;
        const newItems = initialized.current ? next.filter(item => !seen.current.has(item.id)) : [];
        seen.current = new Set(next.map(item => item.id));
        initialized.current = true;
        setItems(next);
        setRead(current => new Set([...current, ...(receipts.data ?? []).map(row => row.notification_id)]));
        setError(false);
        if (newItems.length) { setToast(newItems[0]); window.dispatchEvent(new Event("ora:activity")); }
      } catch { if (active) setError(true); }
      finally {
        inFlight = false;
        if (active) setLoading(false);
        if (active && queued) { queued = false; void refresh(); }
      }
    }
    function schedule() { clearTimeout(debounce); debounce = setTimeout(() => void refresh(), 250); }
    refreshRef.current = () => void refresh();
    const channel = supabase.channel(`crm-notifications-${staffId}`).on("postgres_changes", { event:"INSERT", schema:"public", table:"crm_notifications" }, schedule).subscribe(status => {
      if (!active) return;
      setLive(status === "SUBSCRIBED");
      if (status === "SUBSCRIBED") void refresh();
    });
    void refresh();
    const interval = window.setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 60_000);
    const onFocus = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => { active=false; clearTimeout(debounce); window.clearInterval(interval); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onFocus); void supabase.removeChannel(channel); };
  }, [staffId, supabase]);

  useEffect(() => { if (!toast) return; const timeout = window.setTimeout(() => setToast(null), 8000); return () => window.clearTimeout(timeout); }, [toast]);

  const markRead = useCallback(async (ids: string[]) => {
    if (!ids.length) return true;
    setSaving(true); setWriteError(false);
    try {
      const savedIds = ids.filter(id => !id.startsWith("test-"));
      if (savedIds.length) {
        const { error: failure } = await supabase.from("crm_notification_reads").upsert(savedIds.map(id => ({ staff_id:staffId, notification_id:id })), { onConflict:"staff_id,notification_id", ignoreDuplicates:true });
        if (failure) throw failure;
      }
      setRead(current => new Set([...current, ...ids]));
      return true;
    } catch { setWriteError(true); return false; }
    finally { setSaving(false); }
  }, [staffId, supabase]);
  const show = useCallback(() => { setHistoryOpen(false); setOpen(true); setToast(null); }, []);
  const sendTest = () => {
    const sample: Notification = { id:`test-${crypto.randomUUID()}`, kind:"started", title:"Notificare de test", body:"Exemplu: un client a început o sesiune. Marchează această notificare ca citită pentru a o elimina din listă.", href:"/sessions", created_at:new Date().toISOString() };
    setTestNotification(sample); setToast(sample); setOpen(false);
  };
  const visible = allItems.filter(item => historyOpen ? read.has(item.id) : !read.has(item.id));

  return <Context.Provider value={{ unread, open:show }}>{children}
    {toast && !open ? <aside className="ora-notification-toast" aria-live="polite" aria-atomic="true"><span className="ora-notification-event-icon"><EventIcon kind={toast.kind}/></span><button type="button" className="ora-notification-toast-content" onClick={show}><small>ACTIVITATE ORA</small><strong>{toast.title}</strong><span>{toast.body}</span></button><button type="button" className="ora-notification-dismiss" aria-label="Ascunde notificarea" onClick={() => setToast(null)}><X size={16}/></button></aside> : null}
    {open ? <Modal variant="drawer" className="ora-notifications" titleId="ora-notification-title" onClose={() => setOpen(false)}>
      <div className="ora-notification-heading"><span className="ora-notification-heading-icon"><BellRing size={24}/></span><small>LA CURENT CU ORA</small><h2 id="ora-notification-title">Centrul de <em>notificări</em></h2><p>Sesiuni, cereri și activitatea din spațiul tău.</p></div>
      <div className="ora-notification-toolbar"><div className="ora-notification-unread-label">{historyOpen ? "Istoric · citite" : "Necitite"} <span>{historyOpen ? visible.length : unread}</span></div>{!historyOpen ? <button type="button" className="ora-notification-mark" disabled={!unread || saving} onClick={() => void markRead(allItems.filter(item => !read.has(item.id)).map(item => item.id))} aria-label="Marchează toate notificările afișate ca citite" title="Marchează toate ca citite">{saving ? <LoaderCircle size={17} className="animate-spin"/> : <CheckCheck size={19}/>}</button> : null}</div>
      {writeError ? <p className="ora-notification-error" role="alert">Nu am putut salva starea. Încearcă din nou.</p> : null}
      {error ? <div className="ora-notification-error" role="alert">Nu am putut actualiza notificările. <button type="button" onClick={() => refreshRef.current()}><RefreshCw size={13}/> Reîncearcă</button></div> : null}
      <div key={historyOpen ? "history" : "unread"} className="ora-notification-list" aria-busy={loading}>
      {loading ? <div className="ora-notification-empty"><LoaderCircle size={26} className="animate-spin"/><p>Se încarcă notificările…</p></div> : visible.length ? visible.map(item => <article className={`ora-notification-item${historyOpen ? "" : " is-unread"}`} key={item.id}><span className="ora-notification-event-icon"><EventIcon kind={item.kind}/></span><div className="ora-notification-item-copy"><div className="ora-notification-item-top"><time dateTime={item.created_at}>{time(item.created_at)}</time>{!historyOpen ? <span className="ora-notification-dot" aria-label="Necitită"/> : null}</div><Link href={item.href === "/clients" ? "/clients" : "/sessions"} onClick={() => { void markRead([item.id]); setOpen(false); }}><strong>{item.title}</strong><p>{item.body}</p><span className="ora-notification-open">Vezi detalii <ArrowUpRight size={13}/></span></Link></div>{!historyOpen ? <button type="button" className="ora-notification-read" aria-label={`Marchează ca citită: ${item.title}`} title="Marchează ca citită" disabled={saving} onClick={() => void markRead([item.id])}><CheckCheck size={15}/></button> : null}</article>) : <div className="ora-notification-empty"><span><CheckCheck size={28}/></span><h3>{historyOpen ? "Nicio notificare citită" : "Ești la zi"}</h3><p>{historyOpen ? "Notificările pe care le citești se păstrează aici." : "Nu ai notificări necitite. Noile sesiuni și cereri vor apărea aici."}</p></div>}
      </div>
      <footer className="ora-notification-footer"><span className={live ? "is-live" : ""}/>{live ? "Conectat la activitatea ORA" : "Reconectare · verificare automată activă"}<small>{historyOpen ? "Notificări citite din ultimele 100 de evenimente" : "Notificările citite se mută în istoric"}</small><button type="button" className="ora-notification-history" aria-pressed={historyOpen} onClick={() => setHistoryOpen(current => !current)}><History size={13}/>{historyOpen ? "Înapoi la necitite" : "Istoric"}</button><button type="button" className="ora-notification-test" onClick={sendTest}><Bell size={13}/> Testează notificările</button></footer>
    </Modal> : null}
  </Context.Provider>;
}
