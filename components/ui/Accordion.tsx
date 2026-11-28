"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ChevronDown } from "lucide-react";
import "./Accordion.css";

gsap.registerPlugin(useGSAP);

type AccordionItem = { id: string; title: string; icon?: ReactNode; meta?: ReactNode; children: ReactNode };

/** Shared disclosure group: a single open section, stable content and accessible keyboard controls. */
export function Accordion({ items, ariaLabel }: { items: AccordionItem[]; ariaLabel: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return <div className="ora-accordion" role="group" aria-label={ariaLabel}>
    {items.map(item => <AccordionSection key={item.id} item={item} open={openId === item.id} onToggle={() => setOpenId(current => current === item.id ? null : item.id)} />)}
  </div>;
}

function AccordionSection({ item, open, onToggle }: { item: AccordionItem; open: boolean; onToggle: () => void }) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  useGSAP(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.to(panel.current, {
      height: open ? "auto" : 0,
      autoAlpha: open ? 1 : 0,
      duration: reduced ? 0 : 0.36,
      ease: "power2.inOut",
      overwrite: "auto",
    });
  }, { scope: panel, dependencies: [open] });

  return <section className="ora-accordion-item" data-open={open}>
    <h3 className="ora-accordion-heading">
      <button id={`${id}-trigger`} type="button" className="ora-accordion-trigger" aria-expanded={open} aria-controls={`${id}-panel`} onClick={onToggle}>
        {item.icon ? <span className="ora-accordion-icon" aria-hidden="true">{item.icon}</span> : null}
        <span className="ora-accordion-title">{item.title}</span>
        {item.meta !== undefined ? <span className="ora-accordion-meta">{item.meta}</span> : null}
        <ChevronDown size={16} className="ora-accordion-chevron" aria-hidden="true" />
      </button>
    </h3>
    <div ref={panel} id={`${id}-panel`} role="region" aria-labelledby={`${id}-trigger`} aria-hidden={!open} inert={!open} className="ora-accordion-panel" style={{ height: 0, overflow: "hidden", visibility: "hidden" }}>
      <div className="ora-accordion-content">{item.children}</div>
    </div>
  </section>;
}
