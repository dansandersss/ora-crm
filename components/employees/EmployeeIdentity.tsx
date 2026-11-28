"use client";

import Image from "next/image";
import { createContext, useContext, useState, type ReactNode } from "react";
import { employeeAvatarUrl } from "@/lib/employees/profile";

const Identity = createContext<{ name: string; avatarVersion: string | null } | null>(null);

export function EmployeeIdentityProvider({ name, avatarVersion, children }: { name: string; avatarVersion: string | null; children: ReactNode }) {
  return <Identity.Provider value={{ name, avatarVersion }}>{children}</Identity.Provider>;
}

export function EmployeeAvatar({ name, size = 36, className = "", src }: { name?: string; size?: number; className?: string; src?: string | null }) {
  const identity = useContext(Identity);
  const [failed, setFailed] = useState<string | null>(null);
  const source = src !== undefined ? src : employeeAvatarUrl(identity?.avatarVersion ?? null);
  const initials = (name || identity?.name || "ORA").trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join("").toLocaleUpperCase("ro-RO");
  return <span className={`employee-avatar ${className}`} style={{ width: size, height: size }}>{source && failed !== source ? <Image unoptimized src={source} alt="" fill sizes={`${size}px`} className="object-cover" onError={()=>setFailed(source)}/> : initials}</span>;
}
