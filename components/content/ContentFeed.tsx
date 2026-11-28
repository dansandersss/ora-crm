"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ImagePlus, LoaderCircle, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { DashboardAtmosphere } from "@/components/dashboard/DashboardAtmosphere";
import { PageLoader } from "@/components/ui/PageLoader";
import { useBlockTransitions } from "@/hooks/useBlockTransitions";
import { getThemeSnapshot, oraGlassStyle, subscribeToTheme, type OraTheme } from "@/lib/theme";
import { Modal } from "@/components/ui/Modal";
import { FilterChips } from "@/components/ui/FilterChips";
import { formatOraDate } from "@/lib/dashboard/format";
import "@/components/ui/Workspace.css";
import "./ContentFeed.css";

type Category = "news" | "promotions" | "games" | "events";
type Post = { id: string; title: string; body: string; category: Category; image_paths: string[]; status: "draft" | "published"; published_at: string | null; created_at: string; updated_at: string; archived_at: string | null };
type Payload = Pick<Post,"id" | "title" | "body" | "category" | "image_paths" | "status" | "published_at">;
const categories: { value: Category; label: string }[] = [{ value:"news",label:"Noutăți" },{ value:"promotions",label:"Promoții" },{ value:"games",label:"Jocuri noi" },{ value:"events",label:"Evenimente" }];
const labelFor = (category: Category) => categories.find(item => item.value === category)?.label;
const statusFor = (post: Post, now: number) => post.status === "draft" ? "draft" : new Date(post.published_at!).getTime() > now ? "scheduled" : "published";
const inputClass = "mt-2 w-full rounded-xl border border-white/15 bg-black/25 px-3 py-2.5 text-sm text-white outline-none transition focus:border-[#efb349] disabled:opacity-60";

export function ContentFeed({ employeeName, initialTheme = "dark" }: { employeeName: string; initialTheme?: OraTheme }) {
  const motionRef = useBlockTransitions<HTMLDivElement>();
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => initialTheme);
  const supabase = useMemo(() => createClient(), []);
  const [posts,setPosts] = useState<Post[]>([]);
  const [urls,setUrls] = useState<Record<string,string>>({});
  const [filter,setFilter] = useState<Category | "all">("all");
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState<string | null>(null);
  const [notice,setNotice] = useState<string | null>(null);
  const [editor,setEditor] = useState<Post | "new" | null>(null);
  const [archive,setArchive] = useState<Post | null>(null);
  const [working,setWorking] = useState<string | null>(null);
  const [now,setNow] = useState(0);
  const writeBusy = useRef(false);
  const sequence = useRef(0);
  const loadingRequests = useRef(0);
  const imageCache = useRef(new Map<string, { url: string; expiresAt: number }>());
  const load = useCallback(async () => {
    const request = ++sequence.current;
    loadingRequests.current += 1;
    try {
      const {data,error:readError} = await supabase.from("feed_posts").select("*").is("archived_at",null).order("created_at",{ascending:false});
      if (readError) throw readError;
      const rows = (data ?? []) as Post[];
      const paths = [...new Set(rows.flatMap(post => post.image_paths))];
      const images: Record<string,string> = {};
      const pendingPaths = paths.filter(path => {
        const cached = imageCache.current.get(path);
        if (cached && cached.expiresAt > Date.now()) { images[path] = cached.url; return false; }
        return true;
      });
      if (pendingPaths.length) {
        const {data:signed,error:imageError} = await supabase.storage.from("feed-images").createSignedUrls(pendingPaths,3600);
        if (imageError || signed?.some(entry => entry.error)) throw imageError ?? new Error("Feed image unavailable");
        for (const entry of signed ?? []) if (entry.path && entry.signedUrl) {
          images[entry.path] = entry.signedUrl;
          imageCache.current.set(entry.path, { url:entry.signedUrl, expiresAt:Date.now()+45*60_000 });
        }
      }
      for (const path of imageCache.current.keys()) if (!paths.includes(path)) imageCache.current.delete(path);
      if (request !== sequence.current) return;
      setPosts(rows); setUrls(images); setError(null); setNow(Date.now());
    } catch { if (request === sequence.current) setError("Postările nu au putut fi încărcate. Încearcă din nou."); }
    finally { loadingRequests.current -= 1; if (request === sequence.current) setLoading(false); }
  }, [supabase]);
  useEffect(() => { const timer=window.setTimeout(() => void load(),0); const interval=window.setInterval(() => { if(document.visibilityState === "visible" && loadingRequests.current === 0) void load(); },60000); return () => { clearTimeout(timer); clearInterval(interval); sequence.current += 1; }; },[load]);
  const save = async (payload: Payload, original: Post | null) => {
    const response = original
      ? await supabase.from("feed_posts").update(payload).eq("id",payload.id).eq("updated_at",original.updated_at).select("id").maybeSingle()
      : await supabase.from("feed_posts").insert(payload).select("id").single();
    if(response.error) throw new Error("Postarea nu a putut fi salvată. Verifică accesul și încearcă din nou.");
    if(!response.data) throw new Error("Postarea s-a modificat între timp. Închide editorul și reîncarcă lista.");
    setNotice(payload.status === "draft" ? "Ciorna a fost salvată." : new Date(payload.published_at!).getTime()>Date.now() ? "Postarea a fost programată." : "Postarea a fost publicată.");
    await load();
  };
  const toggle = async (post: Post) => {
    if(writeBusy.current) return;
    writeBusy.current=true; setWorking(post.id); setNotice(null);
    try {
      const published = statusFor(post,now) === "published";
      const {data,error:updateError}=await supabase.from("feed_posts").update({status:published?"draft":"published",published_at:published?null:new Date().toISOString()}).eq("id",post.id).eq("updated_at",post.updated_at).select("id").maybeSingle();
      if(updateError || !data) throw new Error("Postarea nu a putut fi actualizată. Reîncarcă lista și încearcă din nou.");
      setNotice(published?"Postarea a fost retrasă din feedul public.":"Postarea a fost publicată."); await load();
    } catch(reason) {setError(reason instanceof Error?reason.message:"Actualizarea nu a reușit.");}
    finally {writeBusy.current=false;setWorking(null);}
  };
  const archivePost = async () => {
    if(!archive || writeBusy.current) return;
    writeBusy.current=true; setWorking(archive.id);
    try {
      const {data,error:archiveError}=await supabase.from("feed_posts").update({archived_at:new Date().toISOString(),status:"draft",published_at:null}).eq("id",archive.id).eq("updated_at",archive.updated_at).select("id").maybeSingle();
      if(archiveError || !data) throw new Error("Postarea nu a putut fi arhivată. Reîncarcă lista și încearcă din nou.");
      setArchive(null);setNotice("Postarea a fost arhivată și retrasă din feed.");await load();
    }catch(reason){setError(reason instanceof Error?reason.message:"Arhivarea nu a reușit.");}
    finally{writeBusy.current=false;setWorking(null);}
  };
  const visible = posts.filter(post => filter === "all" || post.category === filter);
  return <div ref={motionRef} className="feed-page" data-theme={theme} data-motion-ready={!loading} data-motion-view={filter}>
    <DashboardAtmosphere />
    {loading ? <PageLoader label="Se încarcă postările…" /> : <div className="feed-workspace">
    <div className="feed-heading" data-motion="heading" data-motion-key="feed-heading"><DashboardHeader title={{before:"Con",accent:"ținut"}} subtitle="Noutăți, jocuri și evenimente pentru comunitatea ORA." employeeName={employeeName} initialTheme={initialTheme}/></div>
    <div className="feed-toolbar" data-motion="toolbar" data-motion-key="feed-toolbar"><FilterChips style={oraGlassStyle} ariaLabel="Categorii postări" value={filter} onChange={setFilter} items={[{value:"all",label:"Toate",count:posts.length},...categories.map(category=>({...category,count:posts.filter(post=>post.category===category.value).length}))]}/><div className="feed-toolbar-actions"><button type="button" className="feed-refresh" style={oraGlassStyle} aria-label="Reîncarcă postările" onClick={()=>void load()}><RefreshCw size={18}/></button><button type="button" onClick={()=>setEditor("new")} className="feed-new"><Plus size={18}/>Postare nouă</button></div></div>
    {notice?<p role="status" className="feed-notice">{notice}</p>:null}
    {error?<div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300/25 bg-red-500/5 p-3 text-sm text-red-100">{error}<button onClick={()=>void load()} className="inline-flex cursor-pointer items-center gap-2 text-[#efb349]"><RefreshCw className="size-4"/>Reîncearcă</button></div>:null}
    <section aria-label="Postări ORA" className="feed-posts">{visible.length?visible.map((post)=>{
      const status=statusFor(post,now);
      return <article key={post.id} className="feed-card" style={oraGlassStyle} data-motion="card" data-motion-key={post.id}>
        <button type="button" className="feed-card-open" onClick={()=>setEditor(post)} aria-label={`Editează ${post.title}`} />
        <div data-motion-detail="media" className="feed-cover relative grid h-[96px] w-[166px] shrink-0 cursor-pointer place-items-center overflow-hidden rounded-[18px] border border-[#d9a441]/30 bg-[#d9a441]/5 text-[#efb349]">{urls[post.image_paths[0]]?<Image unoptimized fill sizes="(max-width: 639px) 100vw, 166px" src={urls[post.image_paths[0]]} alt="" className="object-cover object-center"/>:<ImagePlus className="size-8" strokeWidth={1.25}/>}</div>
        <div className="feed-copy min-w-0 flex-1"><div className="flex flex-wrap items-center gap-3"><h2 className="break-words">{post.title}</h2><span className={`feed-status ${status}`}>{status==="published"?"Publicată":status==="scheduled"?"Programată":"Ciornă"}</span></div><p className="mt-2 text-xs text-white/45">{labelFor(post.category)} · {post.image_paths.length} {post.image_paths.length===1?"imagine":"imagini"} · {formatOraDate(post.published_at ?? post.created_at)}</p><p className="mt-2 line-clamp-2 whitespace-pre-line text-sm leading-6 text-white/55">{post.body}</p></div>
        <div className="feed-card-actions"><button type="button" role="switch" aria-checked={status==="published"} aria-label={`${status==="published"?"Retrage":"Publică acum"}: ${post.title}`} disabled={working!==null} onClick={()=>void toggle(post)} className={`feed-switch ${status==="published"?"on":""}`}><span/>{working===post.id?<LoaderCircle className="absolute size-4 animate-spin"/>:null}</button><button onClick={()=>setEditor(post)} aria-label={`Modifică ${post.title}`} className="feed-icon"><Pencil className="size-4"/></button><button disabled={working!==null} onClick={()=>setArchive(post)} aria-label={`Arhivează ${post.title}`} className="feed-icon hover:text-red-200"><Trash2 className="size-4"/></button></div>
      </article>;
    }):<div className="feed-empty" style={oraGlassStyle} data-motion="card" data-motion-key={`empty-${filter}`}><ImagePlus className="mx-auto size-9 text-[#efb349]/60"/><h2 className="mt-4 font-semibold text-white">{posts.length?"Nicio postare în această categorie":"Prima noutate începe aici"}</h2><p className="mt-2 text-sm text-white/50">Creează o postare pentru comunitatea ORA.</p><button onClick={()=>setEditor("new")} className="mt-5 cursor-pointer text-sm font-semibold text-[#efb349]">+ Postare nouă</button></div>}</section>
  </div>}{editor?<PostEditor key={editor==="new"?"new":editor.id} post={editor==="new"?null:editor} existingUrls={urls} onClose={()=>setEditor(null)} onSave={save}/>:null}
  {archive?<Modal titleId="archive-post-title" busy={working!==null} onClose={()=>setArchive(null)}><h2 id="archive-post-title" className="text-xl font-bold">Arhivezi postarea?</h2><p className="mt-3 text-sm leading-6 text-white/60">„{archive.title}” nu va mai apărea în feedul public. Datele rămân păstrate.</p>{error?<p role="alert" className="mt-3 text-sm text-red-200">{error}</p>:null}<div className="mt-6 flex justify-end gap-3"><button disabled={working!==null} onClick={()=>setArchive(null)} className="cursor-pointer px-3 text-sm text-white/60">Anulează</button><button disabled={working!==null} onClick={()=>void archivePost()} className="cursor-pointer rounded-xl bg-[#efb349] px-4 py-2.5 text-sm font-bold text-[#241604]">{working?"Se arhivează…":"Arhivează"}</button></div></Modal>:null}</div>;
}

function toLocalInput(value: string) {const date=new Date(value);return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}T${String(date.getHours()).padStart(2,"0")}:${String(date.getMinutes()).padStart(2,"0")}`;}
function PostEditor({post,existingUrls,onClose,onSave}:{post:Post|null;existingUrls:Record<string,string>;onClose:()=>void;onSave:(payload:Payload,original:Post|null)=>Promise<void>}) {
  const supabase=useMemo(()=>createClient(),[]);
  const [id]=useState(()=>post?.id ?? crypto.randomUUID());
  const [title,setTitle]=useState(post?.title ?? "");const [body,setBody]=useState(post?.body ?? "");const [category,setCategory]=useState<Category>(post?.category ?? "news");
  const [paths,setPaths]=useState(post?.image_paths ?? []);const [urls,setUrls]=useState(existingUrls);
  const [mode,setMode]=useState<"draft"|"publish"|"schedule">(()=>post?.status==="published"?(new Date(post.published_at!).getTime()>Date.now()?"schedule":"publish"):"draft");
  const [schedule,setSchedule]=useState(post?.published_at?toLocalInput(post.published_at):"");
  const [saving,setSaving]=useState(false);const [uploading,setUploading]=useState(false);const [error,setError]=useState<string|null>(null);
  const busy=useRef(false);const uploadBusy=useRef(false);
  const save=async(event:React.FormEvent)=>{
    event.preventDefault();if(busy.current || uploadBusy.current)return;
    if(!title.trim() || !body.trim()){setError("Completează titlul și conținutul postării.");return;}
    const scheduled=new Date(schedule);
    if(mode==="schedule" && (!schedule || !Number.isFinite(scheduled.getTime()) || scheduled.getTime()<=Date.now())){setError("Alege o dată și o oră viitoare.");return;}
    busy.current=true;setSaving(true);setError(null);
    try{await onSave({id,title:title.trim(),body:body.trim(),category,image_paths:paths,status:mode==="draft"?"draft":"published",published_at:mode==="draft"?null:mode==="schedule"?scheduled.toISOString():post?.status==="published" && new Date(post.published_at!).getTime()<=Date.now()?post.published_at:new Date().toISOString()},post);onClose();}
    catch(reason){setError(reason instanceof Error?reason.message:"Nu s-a putut salva postarea.");}
    finally{busy.current=false;setSaving(false);}
  };
  const upload=async(files:FileList|null)=>{
    if(!files || uploadBusy.current)return;const selected=Array.from(files);
    if(paths.length+selected.length>6){setError("Poți adăuga maximum 6 imagini.");return;}
    if(selected.some(file=>!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024)){setError("Folosește imagini JPG, PNG sau WebP, de maximum 8 MB fiecare.");return;}
    uploadBusy.current=true;setUploading(true);setError(null);
    try{for(const file of selected){const extension=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";const path=`${id}/${crypto.randomUUID()}.${extension}`;const {error:uploadError}=await supabase.storage.from("feed-images").upload(path,file,{contentType:file.type,upsert:false});if(uploadError)throw uploadError;setPaths(current=>[...current,path]);const {data:signed}=await supabase.storage.from("feed-images").createSignedUrl(path,3600);if(signed?.signedUrl)setUrls(current=>({...current,[path]:signed.signedUrl}));}}
    catch{setError("Unele imagini nu au putut fi încărcate. Imaginile reușite sunt păstrate; încearcă din nou pentru celelalte.");}
    finally{uploadBusy.current=false;setUploading(false);}
  };
  return <Modal titleId="post-editor-title" busy={saving||uploading} onClose={onClose} size="lg" className="feed-editor"><form onSubmit={save}>
    <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.2em] text-[#efb349]">ORA · Feed</p><h2 id="post-editor-title" className="mt-2 text-2xl font-bold">{post?"Editează postarea":"Postare nouă"}</h2><p className="mt-2 text-sm text-white/50">Noutăți pentru comunitatea ORA.</p></div></div>
    <fieldset disabled={saving||uploading} className="mt-6 space-y-4"><label className="block text-sm text-white/70">Titlu<input autoFocus required maxLength={160} value={title} onChange={event=>setTitle(event.target.value)} className={inputClass} placeholder="Ce se întâmplă nou la ORA?"/></label><label className="block text-sm text-white/70">Categorie<select value={category} onChange={event=>setCategory(event.target.value as Category)} className={inputClass}>{categories.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label className="block text-sm text-white/70">Conținut<textarea required maxLength={20000} rows={7} value={body} onChange={event=>setBody(event.target.value)} className={`${inputClass} resize-y`} placeholder="Scrie anunțul pentru utilizatori…"/></label>
    <div><div className="flex items-center justify-between"><p className="text-sm text-white/70">Imagini <span className="text-white/35">{paths.length}/6</span></p><label className="cursor-pointer text-xs font-semibold text-[#efb349]">+ Adaugă imagini<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={paths.length>=6} className="sr-only" onChange={event=>{void upload(event.target.files);event.target.value="";}}/></label></div><p className="mt-1 text-xs text-white/35">JPG, PNG, WebP · maximum 8 MB/imagine · prima imagine este coperta</p>{paths.length?<div className="mt-3 grid grid-cols-3 gap-2">{paths.map((path,index)=><div key={path} className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-xl border border-[#d9a441]/25 bg-white/5">{urls[path]?<Image unoptimized fill sizes="(max-width: 639px) 30vw, 200px" src={urls[path]} alt={`Imagine ${index+1}`} className="object-cover object-center"/>:<ImagePlus className="size-6 text-[#efb349]"/>}<button type="button" aria-label={`Elimină imaginea ${index+1}`} onClick={()=>setPaths(current=>current.filter(value=>value!==path))} className="absolute right-1 top-1 cursor-pointer rounded-full bg-black/75 p-1 text-white"><X className="size-3"/></button></div>)}</div>:<div className="mt-3 grid h-24 place-items-center rounded-xl border border-dashed border-[#d9a441]/25 bg-white/[.025] text-[#efb349]/55"><ImagePlus className="size-7" strokeWidth={1.2}/></div>}</div>
    <label className="block text-sm text-white/70">Publicare<select value={mode} onChange={event=>setMode(event.target.value as typeof mode)} className={inputClass}><option value="draft">Salvează ca ciornă</option><option value="publish">Publică acum</option><option value="schedule">Programează</option></select></label>{mode==="schedule"?<label className="block text-sm text-white/70">Data și ora locală<input required type="datetime-local" value={schedule} onChange={event=>setSchedule(event.target.value)} className={inputClass}/></label>:null}
    </fieldset>{uploading?<p role="status" className="mt-4 text-sm text-[#efb349]">Se încarcă imaginile…</p>:null}{error?<p role="alert" className="mt-4 text-sm text-red-200">{error}</p>:null}<div className="mt-7 flex justify-end gap-3"><button type="button" disabled={saving||uploading} onClick={onClose} className="cursor-pointer px-3 text-sm text-white/60">Anulează</button><button type="submit" disabled={saving||uploading} className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#efb349] px-5 py-3 text-sm font-bold text-[#241604] disabled:opacity-50">{saving?<><LoaderCircle className="size-4 animate-spin"/>Se salvează…</>:mode==="draft"?"Salvează ciorna":mode==="schedule"?"Programează postarea":"Publică postarea"}</button></div>
  </form></Modal>;
}
