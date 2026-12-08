"use client";

import {useEffect,useRef,useState} from "react";
import {useSharedClock} from "@/hooks/useSharedClock";
import type {AddPrepaidPartyMember,PrepaidPartyCustomer} from "@/lib/sessions/types";

type Props={hostSessionId:string;hostEndsAt:string|null;stationName:string|null;disabled:boolean;searchCustomers:(search:string)=>Promise<PrepaidPartyCustomer[]>;onAdd:(input:AddPrepaidPartyMember)=>Promise<void>;onBusyChange:(busy:boolean)=>void;onSaved:()=>void};
const errors:Record<string,string>={INSUFFICIENT_PREPAID_TIME:'Clientul nu mai are suficient timp. Reîncarcă lista.',DURATION_EXCEEDS_HOST:'Durata depășește timpul rămas al gazdei. Alege mai puține minute.',CUSTOMER_ALREADY_HAS_SESSION:'Clientul are deja o sesiune activă sau programată.',PARTY_FULL:'Grupul este complet.',SESSION_NOT_PARTY_ELIGIBLE:'Sesiunea gazdei trebuie să fie activă.',PARTY_NOT_FOUND:'Grupul nu mai este disponibil.',PLAYER_ALREADY_IN_PARTY:'Clientul este deja într-un grup.',START_REQUEST_CONFLICT:'Reîncarcă datele înainte de o nouă adăugare.'};
export function PrepaidPartyMemberForm({hostSessionId,hostEndsAt,stationName,disabled,searchCustomers,onAdd,onBusyChange,onSaved}:Props){
 const [search,setSearch]=useState(''),[customers,setCustomers]=useState<PrepaidPartyCustomer[]>([]),[selected,setSelected]=useState(''),[draft,setDraft]=useState<string|null>(null),[loading,setLoading]=useState(true),[failure,setFailure]=useState(''),[retry,setRetry]=useState(0);
 const pending=useRef(false),request=useRef<AddPrepaidPartyMember|null>(null),now=useSharedClock();
 const customer=customers.find(item=>item.user_id===selected);
 const hostLimit=now&&hostEndsAt?Math.max(0,Math.ceil((Date.parse(hostEndsAt)-now)/60000)):0;
 const limit=Math.min(Number(customer?.prepaid_minutes??0),hostLimit,720);
 const minutesText=draft??String(Math.min(limit,60)),minutes=Number(minutesText);
 const valid=!!customer&&Number.isInteger(minutes)&&minutes>0&&minutes<=limit;
 useEffect(()=>{let active=true;const timer=window.setTimeout(()=>{setLoading(true);searchCustomers(search).then(rows=>{if(active){setCustomers(rows);setFailure('');}}).catch(()=>{if(active)setFailure('Lista clienților nu a putut fi încărcată.');}).finally(()=>{if(active)setLoading(false);});},200);return()=>{active=false;window.clearTimeout(timer);};},[search,searchCustomers,retry]);
 const submit=async()=>{if(pending.current||disabled||!valid)return;pending.current=true;onBusyChange(true);setFailure('');try{request.current??={hostSessionId,userId:selected,minutes,requestId:crypto.randomUUID()};await onAdd(request.current);request.current=null;setSelected('');setDraft(null);setRetry(value=>value+1);onSaved();}catch(reason){const message=reason&&typeof reason==='object'&&'message'in reason?String(reason.message):'';setFailure(Object.entries(errors).find(([code])=>message.includes(code))?.[1]??'Adăugarea nu a putut fi confirmată. Reîncearcă; aceeași cerere nu scade timpul de două ori.');}finally{pending.current=false;onBusyChange(false);}};
 return <div className="manage-party-add prepaid-party-form">
  <h4>Adaugă un client cu timp disponibil</h4><p>Joacă pe {stationName||'stația gazdei'}, fără o a doua stație.</p>
  <label htmlFor="party-customer-search">Caută după nume sau telefon</label><input id="party-customer-search" type="search" maxLength={80} value={search} disabled={disabled} onChange={event=>{setSearch(event.target.value);setSelected('');setDraft(null);request.current=null;}} placeholder="Nume sau telefon"/>
  <label htmlFor="party-prepaid-customer">Client și sold disponibil</label><select id="party-prepaid-customer" value={selected} disabled={disabled||loading} onChange={event=>{setSelected(event.target.value);setDraft(null);request.current=null;}}><option value="">{loading?'Se încarcă…':customers.length?'Alege clientul':'Niciun client eligibil cu timp disponibil'}</option>{customers.map(item=><option key={item.user_id} value={item.user_id}>{item.full_name||'Client ORA'} · {item.prepaid_minutes} min · {item.phone}</option>)}</select>
  {customer?<><label htmlFor="party-prepaid-minutes">Minute de folosit · maximum {limit}</label><input id="party-prepaid-minutes" type="number" min={1} max={limit} step={1} disabled={disabled} value={minutesText} onChange={event=>{setDraft(event.target.value);request.current=null;}}/><p>Se scad {minutes||0} minute din soldul clientului. Timerul lui începe acum și se oprește cel târziu odată cu sesiunea gazdei.</p><button type="button" className="manage-party-primary" disabled={disabled||!valid} onClick={()=>void submit()}>{disabled?'Se adaugă…':`Adaugă pe ${stationName||'stația gazdei'} · ${minutes||0} min`}</button></>:null}
  {failure?<div role="alert"><p>{failure}</p><button type="button" className="manage-party-link" disabled={disabled} onClick={()=>setRetry(value=>value+1)}>Reîncarcă lista</button></div>:null}
 </div>;
}
