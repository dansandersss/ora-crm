"use client";

import { useRef, useSyncExternalStore } from "react";
import { getThemeSnapshot, subscribeToTheme } from "@/lib/theme";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

gsap.registerPlugin(useGSAP);

/** A reusable, pointer-safe gold runner around its parent card's rounded border. */
export function BorderTrace({ radius = 19, duration = 3.2 }: { radius?: number; duration?: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => "dark");

  useGSAP((_context, contextSafe) => {
    const overlay = ref.current;
    const card = overlay?.parentElement;
    if (!overlay || !card || !contextSafe || theme === "light") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const paths = overlay.querySelectorAll("rect");
    const runner = gsap.to(paths, {
      attr: { "stroke-dashoffset": -100 }, duration, repeat: -1, ease: "none", paused: true,
    });
    let hovered = false;
    let focused = card.contains(document.activeElement);
    let engaged = false;
    let presence: gsap.core.Timeline | null = null;
    gsap.set(paths, { strokeDasharray: "0 100" });

    const update = contextSafe(() => {
      const active = !reduced.matches && (hovered || focused);
      if (active === engaged && !reduced.matches) return;
      engaged = active;
      presence?.kill();
      if (reduced.matches) {
        runner.pause();
        gsap.set(overlay, { opacity: 0 });
        gsap.set(paths, { strokeDasharray: "0 100" });
        return;
      }
      if (active) {
        runner.play();
        // Grow a short moving spark into the full runner, rather than showing the entire dash at once.
        presence = gsap.timeline({ delay: 0.04, defaults: { ease: "sine.inOut" } })
          .to(overlay, { opacity: 1, duration: 0.48 }, 0)
          .to(paths, { strokeDasharray: index => index === 0 ? "25 75" : "18 82", duration: 0.62 }, 0);
      } else {
        // Let the line keep travelling as it fades, so adjacent cards gently crossfade.
        presence = gsap.timeline({ defaults: { ease: "sine.inOut" }, onComplete: () => { if (!engaged) runner.pause(); } })
          .to(overlay, { opacity: 0, duration: 0.42 }, 0)
          .to(paths, { strokeDasharray: "0 100", duration: 0.36 }, 0);
      }
    });
    const enter = (event: PointerEvent) => { if (event.pointerType === "touch") return; hovered = true; update(); };
    const leave = () => { hovered = false; update(); };
    const focusIn = () => { focused = true; update(); };
    const focusOut = (event: FocusEvent) => {
      if (!card.contains(event.relatedTarget as Node | null)) { focused = false; update(); }
    };
    card.addEventListener("pointerenter", enter);
    card.addEventListener("pointerleave", leave);
    card.addEventListener("pointercancel", leave);
    card.addEventListener("focusin", focusIn);
    card.addEventListener("focusout", focusOut);
    reduced.addEventListener("change", update);
    return () => {
      card.removeEventListener("pointerenter", enter);
      card.removeEventListener("pointerleave", leave);
      card.removeEventListener("pointercancel", leave);
      card.removeEventListener("focusin", focusIn);
      card.removeEventListener("focusout", focusOut);
      reduced.removeEventListener("change", update);
    };
  }, { scope: ref, dependencies: [duration, theme], revertOnUpdate: true });

  return <svg ref={ref} className="ora-border-trace" style={{ position: "absolute", inset: 0, zIndex: 5, width: "100%", height: "100%", opacity: 0, pointerEvents: "none", color: "var(--ora-gold, #d9a441)" }} aria-hidden="true" focusable="false" fill="none">
    <rect style={{ width: "calc(100% - 2px)", height: "calc(100% - 2px)" }} x="1" y="1" rx={radius} pathLength="100" stroke="currentColor" strokeWidth="4" strokeDasharray="25 75" opacity="0.18" />
    <rect style={{ width: "calc(100% - 2px)", height: "calc(100% - 2px)" }} x="1" y="1" rx={radius} pathLength="100" stroke="#ffda87" strokeWidth="1.5" strokeDasharray="18 82" strokeLinecap="round" />
  </svg>;
}
