"use client";

import { useState, useSyncExternalStore } from "react";
import { EmployeeAvatar } from "@/components/employees/EmployeeIdentity";
import { OraLogo } from "@/components/ui/OraLogo";
import Link from "next/link";
import { ArrowUpRight, BookOpen, ChevronRight, CircleHelp, FileText, Gamepad2, Info, LogOut, Megaphone, ShieldCheck, TrendingUp, Users } from "lucide-react";
import { logout } from "@/app/auth/actions";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { DashboardAtmosphere } from "@/components/dashboard/DashboardAtmosphere";
import { Accordion } from "@/components/ui/Accordion";
import { Modal } from "@/components/ui/Modal";
import { useBlockTransitions } from "@/hooks/useBlockTransitions";
import { getThemeSnapshot, oraGlassStyle, subscribeToTheme, type OraTheme } from "@/lib/theme";
import type { StaffRole } from "@/lib/auth/types";
import { guides, referenceDocuments, type HelpDocument } from "./help-content";
import "@/components/ui/Workspace.css";
import "./MoreWorkspace.css";

const icons = { sessions: Gamepad2, clients: Users, content: Megaphone, statistics: TrendingUp, about: Info, terms: FileText, privacy: ShieldCheck };
const roles: Record<StaffRole,string> = { owner: "Proprietar", admin: "Administrator", reception: "Recepție" };

export function MoreWorkspace({ employeeName, email, role, appVersion, initialTheme = "dark" }: { employeeName: string; email: string; role: StaffRole; appVersion: string; initialTheme?: OraTheme }) {
  const motionRef = useBlockTransitions<HTMLDivElement>({ viewport: true, lightweight: true });
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => initialTheme);
  const [document, setDocument] = useState<HelpDocument | null>(null);
  return <div ref={motionRef} className="more-page" data-theme={theme} data-motion-ready="true">
    <DashboardAtmosphere/>
    <div className="more-workspace">
      <div className="more-heading" data-motion="heading" data-motion-key="more-heading"><DashboardHeader title={{before:"Mai ",accent:"mult"}} subtitle="Ghiduri, informații și tot ce te ajută în activitatea ORA." employeeName={employeeName} initialTheme={initialTheme}/></div>
      <div className="more-layout">
        <div className="more-main">
          <section className="more-panel more-intro" style={oraGlassStyle} data-motion="card" data-motion-key="more-about">
            <div><span className="more-eyebrow">ORA · Control Panel</span><h2>Un singur loc.<br/><span>Toată activitatea ORA.</span></h2><p>Stații de gaming, sesiuni, clienți și seri de film. Un spațiu de lucru creat pentru echipă, ca fiecare zi la ORA să fie mai ușor de organizat.</p><button type="button" className="more-text-action" onClick={()=>setDocument(referenceDocuments[0])}>Despre aplicație <ArrowUpRight size={16}/></button></div>
            <div className="more-brand" aria-hidden="true"><OraLogo alt="" initialTheme={initialTheme}/></div>
          </section>
          <section className="more-guides" aria-labelledby="more-guides-title">
            <div className="more-section-heading" data-motion="heading" data-motion-key="guides-heading"><span className="more-section-icon"><BookOpen size={18}/></span><div><h2 id="more-guides-title">Ghidul <span>echipei</span></h2><p>Pașii esențiali, de la prima sesiune la raportare.</p></div></div>
            <div className="more-guide-grid">{guides.map(guide=>{const Icon=icons[guide.id as keyof typeof icons];return <button type="button" key={guide.id} className="more-panel more-guide" style={oraGlassStyle} onClick={()=>setDocument(guide)} data-motion="card" data-motion-key={guide.id}><span className="more-guide-icon"><Icon size={21}/></span><ArrowUpRight size={18} className="more-guide-arrow"/><h3>{guide.title}</h3><p>{guide.summary}</p><span className="more-guide-link">Citește ghidul <ChevronRight size={14}/></span></button>;})}</div>
          </section>
          <section className="more-panel more-faq" style={oraGlassStyle} data-motion="card" data-motion-key="more-faq" aria-labelledby="more-faq-title">
            <div className="more-section-heading"><span className="more-section-icon"><CircleHelp size={18}/></span><div><h2 id="more-faq-title">Întrebări <span>frecvente</span></h2><p>Răspunsuri utile în timpul lucrului.</p></div></div>
            <Accordion ariaLabel="Ajutor pentru utilizarea ORA" items={[
              {id:"refresh",title:"Datele par neactualizate. Ce fac?",children:<p>Folosește butonul de reîncărcare al paginii și verifică intervalul sau filtrele active. Dacă apare o eroare după o operațiune, verifică rezultatul înainte de a o repeta, apoi cere ajutor administratorului dacă problema persistă.</p>},
              {id:"money",title:"De ce venitul calculat diferă de încasări?",children:<p>Venitul calculat folosește tarifele salvate pentru sesiuni. Încasările reflectă plățile efectiv înregistrate. O sesiune și o plată nu sunt același lucru; consultă explicațiile din Statistici înainte să compari valorile.</p>},
              {id:"access",title:"Cum primesc acces sau ajutor?",children:<p>Conturile de angajat au nevoie de aprobarea administratorului ORA. Pentru o problemă, transmite-i secțiunea, momentul și pașii care au dus la eroare. Nu trimite parole sau coduri de autentificare.</p>},
              {id:"theme",title:"Pot folosi aplicația pe telefon sau în modul de zi?",children:<p>Da. Pe telefon, navigarea se află în partea de jos, iar comutatorul de aspect este lângă avatarul din antet. Pe desktop îl găsești în meniul lateral. Preferința de aspect se păstrează între pagini.</p>},
            ]}/>
          </section>
        </div>
        <aside className="more-side" aria-label="Cont și informații">
          <section className="more-panel more-account" style={oraGlassStyle} data-motion="card" data-motion-key="more-account"><span className="more-eyebrow">Spațiul tău de lucru</span><div className="more-account-identity"><EmployeeAvatar name={employeeName} size={52} className="more-avatar"/><div><h2>{employeeName}</h2><p>{roles[role]}</p></div></div><p className="more-email">{email}</p><Link href="/profile" className="more-profile-link">Profilul meu <ArrowUpRight size={16}/></Link><form action={logout}><button type="submit" className="more-logout"><LogOut size={16}/>Deconectează-te</button></form></section>
          <section className="more-panel more-resources" style={oraGlassStyle} data-motion="card" data-motion-key="more-documents"><h2>Informații <span>utile</span></h2><p>Context despre aplicație și utilizarea responsabilă.</p><div>{referenceDocuments.map(item=>{const Icon=icons[item.id as keyof typeof icons];return <button type="button" key={item.id} onClick={()=>setDocument(item)}><Icon size={18}/><span><strong>{item.title}</strong><small>{item.tag}</small></span><ChevronRight size={16}/></button>;})}</div></section>
          <section className="more-note" data-motion="card" data-motion-key="more-version"><span className="more-version-dot"/><div><p>ORA Control Panel <span>v{appVersion}</span></p><small>Creat pentru echipa ORA.</small></div></section>
        </aside>
      </div>
    </div>
    {document?<Modal titleId="more-document-title" size="lg" onClose={()=>setDocument(null)} icon={<BookOpen size={23}/>} className="more-document"><p className="more-eyebrow">{document.tag}</p><h2 id="more-document-title">{document.title}</h2><p className="more-document-summary">{document.summary}</p><div className="more-document-body">{document.sections.map(section=><section key={section.title}><h3>{section.title}</h3>{section.text?<p>{section.text}</p>:null}{section.steps?<ol>{section.steps.map(step=><li key={step}>{step}</li>)}</ol>:null}</section>)}</div><div className="more-document-footer"><button type="button" onClick={()=>setDocument(null)}>Închide</button>{document.href?<Link href={document.href}>{document.linkLabel}<ArrowUpRight size={16}/></Link>:null}</div></Modal>:null}
  </div>;
}
