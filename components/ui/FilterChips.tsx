"use client";

import type { CSSProperties } from "react";

type FilterChip = { value: string; label: string; count?: number };

export function FilterChips<T extends string>({ items, value, onChange, ariaLabel, style }: { items: readonly FilterChip[]; value: T; onChange: (value: T) => void; ariaLabel: string; style?: CSSProperties }) {
  return <nav style={style} aria-label={ariaLabel} className="flex flex-wrap gap-3">{items.map((item) => {
    const active = item.value === value;
    return <button key={item.value} type="button" aria-pressed={active} onClick={() => onChange(item.value as T)} className={`inline-flex h-11 cursor-pointer items-center gap-3 rounded-full border px-4 text-[15px] font-medium transition-all duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#efb349] ${active ? "border-[#efb349] bg-[#efb349] text-[#211606] shadow-[0_0_22px_rgba(239,179,73,.28)] hover:brightness-105" : "border-[#d9a441]/35 bg-white/[.035] text-white/88 backdrop-blur-xl hover:border-[#d9a441]/65 hover:bg-[#d9a441]/[.1] hover:text-[#efb349]"}`}>{item.label}{item.count !== undefined ? <span className={`grid min-w-7 place-items-center rounded-full px-1.5 py-1 text-xs font-bold ${active ? "bg-white/80 text-[#211606]" : "bg-white/85 text-[#16110a]"}`}>{item.count}</span> : null}</button>;
  })}</nav>;
}
