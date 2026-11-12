import Image from "next/image";

export function ClientAvatar({ name, avatarUrl, size = "md" }: { name: string | null; avatarUrl?: string | null; size?: "sm" | "md" | "lg" }) {
  const initials = (name?.trim() || "Client").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const classes = size === "lg" ? "size-16 text-xl" : size === "sm" ? "size-9 text-xs" : "size-11 text-sm";
  return <div className={`relative grid shrink-0 place-items-center overflow-hidden rounded-2xl border border-[#e7a52d]/45 bg-[#181613] font-bold text-[#f2b74a] ${classes}`}>{avatarUrl ? <Image src={avatarUrl} alt="" fill sizes="64px" className="object-cover" /> : initials}</div>;
}

export function ClientStatusBadge({ status }: { status: string }) {
  const blocked = status === "blocked";
  return <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${blocked ? "border-red-400/35 bg-red-500/10 text-red-200" : "border-emerald-300/25 bg-emerald-500/10 text-emerald-200"}`}>{blocked ? "Blocat" : "Activ"}</span>;
}
