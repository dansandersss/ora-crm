"use client";

import type { CSSProperties } from "react";
import { useRef, useSyncExternalStore } from "react";
import { getThemeSnapshot, subscribeToTheme } from "@/lib/theme";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

const particles = [
  [7, 17, 0.46, 15, -8, 13],
  [18, 73, 0.22, 21, 9, 19],
  [27, 37, 0.55, 17, -11, 16],
  [35, 88, 0.3, 12, 7, 22],
  [43, 12, 0.26, 20, -6, 18],
  [52, 53, 0.48, 15, 12, 15],
  [61, 25, 0.3, 19, -10, 20],
  [68, 82, 0.4, 13, 8, 17],
  [75, 44, 0.2, 18, -7, 21],
  [82, 18, 0.42, 14, 10, 14],
  [88, 67, 0.26, 20, -9, 23],
  [94, 35, 0.5, 16, 6, 16],
] as const;

type ParticleStyle = CSSProperties & Record<`--${string}`, string>;

export function DashboardAtmosphere({ animated = true }: { animated?: boolean }) {
  const atmosphereRef = useRef<HTMLDivElement>(null);
  const theme = useSyncExternalStore(subscribeToTheme, getThemeSnapshot, () => "dark");

  useGSAP(() => {
    const root = atmosphereRef.current;
    if (!animated || !root || theme === "light") return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {

    const glow = root.querySelector<HTMLElement>("[data-depth='glow']");
    const streaks = root.querySelector<HTMLElement>("[data-depth='streaks']");
    const dust = root.querySelector<HTMLElement>("[data-depth='dust']");
    if (!glow || !streaks || !dust) return;

    // Move pre-blurred light pools, never animate the blur radius itself.
    const pools = Array.from(root.querySelectorAll<HTMLElement>("[data-light-pool]"));
    const lightMotion = gsap.timeline();
    pools.forEach((pool, index) => {
      const reverse = index % 2 === 1;
      lightMotion.fromTo(pool, {
        xPercent: reverse ? 12 : -12,
        yPercent: reverse ? -8 : 6,
        willChange: "transform",
      }, {
        xPercent: reverse ? -14 : 16,
        yPercent: reverse ? 12 : -10,
        duration: 16 + index * 5,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      }, 0);
    });
    const updateVisibility = () => {
      lightMotion.paused(document.visibilityState !== "visible");
    };
    document.addEventListener("visibilitychange", updateVisibility);
    updateVisibility();

    const moveGlowX = gsap.quickTo(glow, "x", { duration: 1.25, ease: "power3.out" });
    const moveGlowY = gsap.quickTo(glow, "y", { duration: 1.25, ease: "power3.out" });
    const moveStreakX = gsap.quickTo(streaks, "x", { duration: 1, ease: "power3.out" });
    const moveStreakY = gsap.quickTo(streaks, "y", { duration: 1, ease: "power3.out" });
    const moveDustX = gsap.quickTo(dust, "x", { duration: 0.9, ease: "power3.out" });
    const moveDustY = gsap.quickTo(dust, "y", { duration: 0.9, ease: "power3.out" });

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    let pointerFrame = 0;
    let pointerX = 0;
    let pointerY = 0;
    const applyPointer = () => {
      pointerFrame = 0;
      // At the viewport edges the light moves only 18px horizontally and 12px vertically.
      moveGlowX(pointerX * 36);
      moveGlowY(pointerY * 24);
      moveStreakX(pointerX * -8);
      moveStreakY(pointerY * -5);
      moveDustX(pointerX * 18);
      moveDustY(pointerY * 12);
    };
    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !finePointer.matches) return;
      pointerX = event.clientX / window.innerWidth - 0.5;
      pointerY = event.clientY / window.innerHeight - 0.5;
      if (!pointerFrame) pointerFrame = window.requestAnimationFrame(applyPointer);
    };
    const resetPointer = () => {
      window.cancelAnimationFrame(pointerFrame);
      pointerX = 0;
      pointerY = 0;
      applyPointer();
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", resetPointer);
    window.addEventListener("blur", resetPointer);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      document.documentElement.removeEventListener("pointerleave", resetPointer);
      window.removeEventListener("blur", resetPointer);
      window.cancelAnimationFrame(pointerFrame);
      document.removeEventListener("visibilitychange", updateVisibility);
      lightMotion.kill();
      gsap.killTweensOf([glow, streaks, dust]);
    };
    });
    return () => media.revert();
  }, { scope: atmosphereRef, dependencies: [animated, theme], revertOnUpdate: true });

  return (
    <div ref={atmosphereRef} data-ambient-motion={animated ? "animated" : "still"} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(145deg,#0c0b0a_0%,#080808_49%,#0b0907_100%)]" />
      <div data-depth="glow" className="absolute inset-[-5%]">
        <div data-light-pool className="absolute -left-28 top-2 h-[620px] w-[620px] rounded-full bg-[#a66516]/[.18] blur-[105px]" />
        <div data-light-pool className="absolute right-[3%] top-[-22%] h-[560px] w-[560px] rounded-full bg-[#d68f22]/[.14] blur-[120px]" />
        <div data-light-pool className="absolute bottom-[-18%] left-[38%] h-[390px] w-[500px] rounded-full bg-[#7e4c18]/[.08] blur-[125px]" />
      </div>
      <div data-depth="streaks" className="absolute inset-[-4%] opacity-70">
        <div className="ambient-streak absolute left-[3%] top-[48%] h-px w-[78%] rotate-[-11deg] bg-gradient-to-r from-transparent via-[#d9a441]/18 to-transparent" />
        <div className="absolute -right-[8%] bottom-[13%] h-px w-[64%] rotate-[-14deg] bg-gradient-to-r from-transparent via-[#d9a441]/10 to-transparent" />
      </div>
      <div data-depth="dust" className="absolute inset-[-2%]">
        {particles.map(([left, top, opacity, duration, drift, delay], index) => (
          <span
            key={`${left}-${top}`}
            className="dashboard-dust absolute rounded-full bg-[#ffc35b]"
            style={{
              left: `${left}%`,
              top: `${top}%`,
              width: index % 4 === 0 ? 6 : 4,
              height: index % 4 === 0 ? 6 : 4,
              "--particle-opacity": String(opacity),
              "--particle-duration": `${duration}s`,
              "--particle-x": `${drift}px`,
              "--particle-delay": `${-delay}s`,
              filter: index % 3 === 0 ? "blur(2.6px)" : "blur(1.7px)",
            } as ParticleStyle}
          />
        ))}
      </div>
      <div className="dashboard-noise absolute inset-0 opacity-[.035]" />
    </div>
  );
}
