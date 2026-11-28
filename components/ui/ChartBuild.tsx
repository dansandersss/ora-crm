"use client";

import { useRef, type ReactNode } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

gsap.registerPlugin(useGSAP);

/** Builds chart geometry on its first viewport entry and whenever the actual data changes. */
export function ChartBuild({ children, signature, className }: { children: ReactNode; signature: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useGSAP((_context, contextSafe) => {
    const root = ref.current;
    if (!root || !contextSafe) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    const timeline = gsap.timeline({ paused: true, defaults: { ease: "power2.inOut" }, delay: 0.12 });
    root.querySelectorAll<SVGPathElement>("[data-chart-line]").forEach(line => {
      const length = line.getTotalLength();
      gsap.set(line, { strokeDasharray: `${length} ${length}`, strokeDashoffset: length });
      timeline.to(line, { strokeDashoffset: 0, duration: 1.1, clearProps: "strokeDasharray,strokeDashoffset" }, 0);
    });
    root.querySelectorAll("[data-chart-area]").forEach(area => {
      gsap.set(area, { opacity: 0 });
      timeline.to(area, { opacity: 1, duration: 0.4, clearProps: "opacity" }, 0.65);
    });
    root.querySelectorAll<SVGCircleElement>("[data-chart-ring]").forEach(ring => {
      const finalDash = ring.getAttribute("stroke-dasharray") ?? "0 100";
      const offset = Math.abs(Number(ring.getAttribute("stroke-dashoffset") ?? 0));
      const portion = Number.parseFloat(finalDash);
      gsap.set(ring, { strokeDasharray: "0 100" });
      timeline.to(ring, { strokeDasharray: finalDash, duration: Math.max(0.18, portion / 100 * 1.1), ease: "power1.inOut", clearProps: "strokeDasharray" }, offset / 100 * 1.0);
    });
    root.querySelectorAll<HTMLElement>("[data-chart-bar]").forEach((bar, index) => {
      const vertical = bar.dataset.chartBar === "vertical";
      const property = vertical ? "scaleY" : "scaleX";
      gsap.set(bar, { [property]: 0, transformOrigin: vertical ? "50% 100%" : "0% 50%" });
      timeline.to(bar, { [property]: 1, duration: 0.65, ease: "power3.out", clearProps: "transform,transformOrigin" }, Math.min(index * 0.025, 0.3));
    });
    const play = contextSafe(() => { timeline.play(); });
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      play();
    }, { threshold: 0 });
    observer.observe(root);
    const onPreferenceChange = () => {
      if (reduced.matches) { observer.disconnect(); timeline.totalProgress(1); }
    };
    reduced.addEventListener("change", onPreferenceChange);
    return () => { observer.disconnect(); reduced.removeEventListener("change", onPreferenceChange); };
  }, { scope: ref, dependencies: [signature], revertOnUpdate: true });
  return <div ref={ref} className={`ora-chart-build ${className ?? ""}`}>{children}</div>;
}
