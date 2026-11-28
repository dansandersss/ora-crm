"use client";

import { formatMdl } from "@/lib/dashboard/format";
import type { DashboardOverview } from "@/lib/dashboard/types";
import { oraGlassStyle } from "@/lib/theme";
import { BorderTrace } from "@/components/ui/BorderTrace";

function StatIcon({ src }: { src: string }) {
  return (
    <span
      aria-hidden="true"
      className="size-7 bg-[linear-gradient(135deg,#d9a441,#ffa600)]"
      style={{
        WebkitMaskImage: `url(${src})`,
        maskImage: `url(${src})`,
        WebkitMaskPosition: "center",
        maskPosition: "center",
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskSize: "contain",
        maskSize: "contain",
      }}
    />
  );
}

function StatCard({ value, label, iconPath, goldSuffix = false }: { value: string; label: string; iconPath: string; goldSuffix?: boolean }) {
  const suffix = goldSuffix && value.endsWith(" MDL") ? " MDL" : "";
  const main = suffix ? value.slice(0, -suffix.length) : value;

  return (
    <article style={oraGlassStyle} data-stat-card data-motion="metric" data-motion-key={label} className="home-stat home-panel">
      <BorderTrace />
      <div className="pointer-events-none absolute -right-8 -top-10 size-28 rounded-full bg-[#d9a441]/[.06] blur-2xl" />
      <div data-motion-detail="icon" className="ora-depth-icon grid size-14 shrink-0 place-items-center rounded-xl bg-white/[.075] text-[#f2a91c] shadow-[inset_0_1px_0_rgba(255,255,255,.04)]">
        <StatIcon src={iconPath} />
      </div>
      <div className="ora-depth-copy min-w-0">
        <strong className="block text-[1.35rem] font-semibold leading-none text-[#f6f3ee]">
          {main}{suffix ? <span className="text-[#e7a52d]">{suffix}</span> : null}
        </strong>
        <p className="mt-2 text-sm text-white/45">{label}</p>
      </div>
    </article>
  );
}

export function DashboardStats({ overview }: { overview: DashboardOverview }) {
  return (
    <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4 xl:gap-6">
      <StatCard value={String(overview.active_sessions)} label="Sesiuni active" iconPath="/assets/sessions-icon.svg" />
      <StatCard value={`${overview.pc_occupied}/${overview.pc_total}`} label="PC ocupat" iconPath="/assets/pc-icon.svg" />
      <StatCard value={`${overview.ps5_occupied}/${overview.ps5_total}`} label="PS5 ocupat" iconPath="/assets/playstation-icon.svg" />
      <StatCard value={formatMdl(overview.revenue_today_mdl)} label="Încasări azi" iconPath="/assets/money-icon.svg" goldSuffix />
    </section>
  );
}

