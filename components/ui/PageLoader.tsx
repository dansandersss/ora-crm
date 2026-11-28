"use client";

import { useRef } from "react";
import { OraLogo } from "./OraLogo";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

gsap.registerPlugin(useGSAP);

/** Full-page waiting state; unmount it when data is ready so the page's entrance can begin. */
export function PageLoader({ label = "Se încarcă…" }: { label?: string }) {
  const ring = useRef<SVGSVGElement>(null);
  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(ring.current, { rotation: -90 }, {
        rotation: 270, duration: 1.15, repeat: -1, ease: "none", transformOrigin: "50% 50%",
      });
    });
    return () => media.revert();
  }, { scope: ring });

  return <div className="ora-page-loader" role="status" aria-live="polite" style={{
    position: "fixed", inset: 0, zIndex: 100, display: "grid", placeContent: "center", justifyItems: "center", gap: 22,
    background: "radial-gradient(ellipse at 50% 46%,rgba(217,164,65,.1),transparent 55%),var(--ora-ui-page,var(--background,#080808))",
    color: "var(--ora-ui-gold,var(--ora-gold,#d9a441))",
  }}>
    <div aria-hidden="true" style={{ position: "relative", width: 84, height: 84, display: "grid", placeItems: "center" }}>
      <svg ref={ring} viewBox="0 0 84 84" fill="none" style={{ position: "absolute", inset: 0, width: 84, height: 84, transform: "rotate(-90deg)" }}>
        <circle cx="42" cy="42" r="37" stroke="currentColor" strokeWidth="1" opacity="0.15" />
        <circle cx="42" cy="42" r="37" pathLength="100" stroke="currentColor" strokeWidth="2.5" strokeDasharray="64 36" strokeLinecap="round" />
      </svg>
      <OraLogo variant="compact" alt="" width={28} />
    </div>
    <p style={{ margin: 0, fontSize: 13, fontWeight: 500, letterSpacing: ".035em" }}>{label}</p>
  </div>;
}
