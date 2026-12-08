"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { Sparkles, X } from "lucide-react";
import "./Modal.css";

export type ModalProps = {
 titleId?: string; ariaLabel?: string; busy?: boolean; onClose: () => void;
 children: ReactNode; className?: string; size?: "sm" | "md" | "lg";
 variant?: "center" | "drawer"; icon?: ReactNode;
};
let openCount = 0;
let previousOverflow = "";

/** Shared shell only: feature forms own their data, validation and submit actions. */
export function Modal({titleId,ariaLabel,busy=false,onClose,children,className="",size="md",variant="center",icon}:ModalProps) {
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const dialog=ref.current;if(!dialog)return;
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  if(openCount++===0){previousOverflow=document.body.style.overflow;document.body.style.overflow="hidden";}
  dialog.showModal();
  const input=dialog.querySelector<HTMLElement>('input:not([type="hidden"]):not([disabled]),select:not([disabled]),textarea:not([disabled])');
  input?.focus({preventScroll:true});
  return()=>{dialog.close();if(--openCount===0)document.body.style.overflow=previousOverflow;if(previous?.isConnected)previous.focus({preventScroll:true});};
 },[]);
 return <dialog ref={ref} aria-labelledby={titleId} aria-label={titleId?undefined:ariaLabel} aria-busy={busy}
  onCancel={event=>{if(event.target!==event.currentTarget)return;event.preventDefault();if(!busy)onClose();}}
  onClick={event=>{if(event.target!==event.currentTarget||busy)return;const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)onClose();}}
  style={{backdropFilter:"blur(36px) saturate(150%)",WebkitBackdropFilter:"blur(36px) saturate(150%)"}}
  className={`ora-modal ora-modal-${size} ora-modal-${variant} ${className}`}>
   <button type="button" className="ora-modal-close" disabled={busy} onClick={onClose} aria-label="Închide fereastra"><X size={19}/></button>
   {variant==="center"?<div className="ora-modal-mark" aria-hidden="true">{icon??<Sparkles size={23}/>}</div>:null}
   <div className="ora-modal-content">{children}</div>
 </dialog>;
}
