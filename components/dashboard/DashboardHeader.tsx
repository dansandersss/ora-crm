"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { EmployeeAvatar } from "@/components/employees/EmployeeIdentity";
import { NotificationBell } from "@/components/notifications/NotificationCenter";
import { ThemeSwitch } from "@/components/ui/ThemeSwitch";
import type { OraTheme } from "@/lib/theme";
import { formatOraHeaderDate, formatOraTime, getGreeting } from "@/lib/dashboard/format";

type DashboardHeaderProps = {
  firstName?: string;
  leading?: ReactNode;
  employeeName?: string;
  initialTheme?: OraTheme;
  title?: { before: string; accent: string };
  subtitle?: string | null;
};

export function DashboardHeader({ firstName, title, subtitle, employeeName, initialTheme, leading }: DashboardHeaderProps) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const updateClock = () => setNow(new Date());
    updateClock();
    const interval = window.setInterval(updateClock, 15_000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <header className="ora-dashboard-header flex min-h-[76px] flex-wrap items-start justify-between gap-3 sm:gap-6">
      <div className="ora-header-copy min-w-0">
        <div className="ora-header-title-row">
        {leading ? <div className="ora-header-leading">{leading}</div> : null}
        <h1 className="text-[clamp(1.65rem,2.3vw,2.35rem)] break-words font-bold leading-tight tracking-[-0.035em] text-[#f8f6f2]">
          {title ? <>{title.before}<span className="text-[#e7a52d]">{title.accent}</span></> : <>{now ? getGreeting(now) : "Bună"}, <span className="text-[#e7a52d]">{firstName}</span></>}
        </h1>
        {employeeName ? <div className="ora-mobile-header-controls">
          <NotificationBell />
          <Link href="/profile" className="ora-employee-avatar" aria-label={`Profil: ${employeeName}`} title={employeeName}>
            <EmployeeAvatar name={employeeName} size={34} />
          </Link>
          <ThemeSwitch initialTheme={initialTheme} />
        </div> : null}
        </div>
        {subtitle !== null ? <p className="mt-1 text-sm text-white/48 sm:text-base">{subtitle ?? "Totul funcționează perfect"}</p> : null}
      </div>
      <div className="ora-header-right"><NotificationBell className="ora-desktop-notifications"/><div className="ora-header-clock min-w-0 text-right sm:min-w-[170px]">
        <p className="min-h-6 text-sm text-white/48 sm:text-base">{now ? formatOraHeaderDate(now) : ""}</p>
        <p className="mt-0.5 min-h-10 text-[clamp(1.7rem,2.5vw,2.35rem)] font-semibold leading-none text-white">
          {now ? formatOraTime(now) : "--:--"}
        </p>
      </div></div>
    </header>
  );
}

