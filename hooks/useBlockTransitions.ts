"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

gsap.registerPlugin(useGSAP);

/**
 * Reusable entrance choreography. Mark blocks with data-motion="heading|surface|toolbar|metric|card"
 * and a stable data-motion-key. The root's data-motion-ready defers metric reveals until data arrives;
 * data-motion-view starts a fresh card sequence when a filter changes. Refreshes keep the same keys.
 * Optional data-motion-detail="media|icon|glint" supplies the smaller finishing movements.
 */
export function useBlockTransitions<T extends HTMLElement>({ viewport = false, lightweight = false }: { viewport?: boolean; lightweight?: boolean } = {}) {
  const ref = useRef<T>(null);

  useGSAP((_context, contextSafe) => {
    const root = ref.current;
    if (!root || !contextSafe) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compact = window.matchMedia("(max-width: 767px)");
    const seen = new Set<string>();
    const waiting = new Set<HTMLElement>();
    const entered = new WeakSet<HTMLElement>();
    const viewportObserver = new IntersectionObserver(entries => {
      let changed = false;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const element = entry.target as HTMLElement;
        changed = true;
        entered.add(element);
        waiting.delete(element);
        viewportObserver.unobserve(element);
      }
      if (changed) schedule();
    }, { rootMargin: "0px 0px -24px 0px" });
    const active = new Set<gsap.core.Timeline>();
    let view = root.dataset.motionView;
    let visit = 0;
    let frame = 0;
    const clean = "transform,transformOrigin,opacity,visibility,clipPath,willChange";

    const reveal = contextSafe(() => {
      frame = 0;
      if (view !== root.dataset.motionView) {
        view = root.dataset.motionView;
        visit += 1;
      }
      const ready = root.dataset.motionReady !== "false";
      const groups = new Map<string, HTMLElement[]>();
      root.querySelectorAll<HTMLElement>("[data-motion]").forEach((element, index) => {
        if (element.closest("dialog")) return;
        const kind = element.dataset.motion ?? "";
        if (kind === "metric" && !ready) return;
        const key = `${kind}:${kind === "card" ? visit : 0}:${element.dataset.motionKey ?? index}`;
        if (seen.has(key)) return;
        if (waiting.has(element) && !reduced.matches) return;
        if (viewport && !reduced.matches && kind === "card" && !entered.has(element)) {
          const rect = element.getBoundingClientRect();
          if (rect.top >= window.innerHeight - 24 || rect.bottom <= 0) {
            if (!waiting.has(element)) {
              waiting.add(element);
              gsap.set(element, { autoAlpha: 0 });
              viewportObserver.observe(element);
            }
            return;
          }
          entered.add(element);
        }
        if (waiting.delete(element)) viewportObserver.unobserve(element);
        if (reduced.matches) gsap.set(element, { clearProps: clean });
        seen.add(key);
        groups.set(kind, [...(groups.get(kind) ?? []), element]);
      });
      if (reduced.matches || groups.size === 0) return;

      const timeline = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: () => { active.delete(timeline); },
      });
      active.add(timeline);
      for (const [kind, elements] of groups) {
        if (kind === "metric") {
          const values = elements.flatMap(element => Array.from(element.querySelectorAll("strong")));
          const icons = elements.flatMap(element => Array.from(element.querySelectorAll('[data-motion-detail="icon"]')));
          if (values.length) timeline.fromTo(values, { yPercent: 65, autoAlpha: 0 }, {
            yPercent: 0, autoAlpha: 1, duration: 0.58, stagger: 0.07, clearProps: clean,
          }, 0.08);
          if (icons.length) timeline.fromTo(icons, { rotation: -16, scale: 0.78 }, {
            rotation: 0, scale: 1, duration: 0.65, stagger: 0.07, ease: "back.out(1.25)", clearProps: clean,
          }, 0.04);
          continue;
        }
        if (kind === "card") {
          elements.forEach((element, index) => {
            const at = lightweight ? Math.min(index, 3) * 0.045 : 0.08 + Math.min(index, 5) * 0.09;
            if (lightweight) {
              // Glass stays flat: clipping/3D scaling forces expensive backdrop resampling.
              timeline.fromTo(element, { y: 12, autoAlpha: 0, willChange: "transform,opacity" }, {
                y: 0, autoAlpha: 1, duration: 0.42, clearProps: clean,
              }, at);
              return;
            }
            timeline.fromTo(element, {
              y: compact.matches ? 16 : 26, scale: 0.975, rotationX: compact.matches ? 0 : 3,
              transformPerspective: 1000, transformOrigin: "50% 100%", autoAlpha: 0.35,
              clipPath: "inset(5% 0% 0% 0% round 20px)",
            }, {
              y: 0, scale: 1, rotationX: 0, autoAlpha: 1,
              clipPath: "inset(0% 0% 0% 0% round 20px)", duration: 0.78, clearProps: clean,
            }, at);
            const media = element.querySelector('[data-motion-detail="media"]');
            if (media) timeline.fromTo(media, { scale: 1.055, yPercent: 4 }, {
              scale: 1, yPercent: 0, duration: 0.95, clearProps: clean,
            }, at);
            const icon = element.querySelector('[data-motion-detail="icon"]');
            if (icon) timeline.fromTo(icon, { rotation: -12, scale: 0.82 }, {
              rotation: 0, scale: 1, duration: 0.8, ease: "back.out(1.15)", clearProps: clean,
            }, at + 0.08);
            const glint = element.querySelector('[data-motion-detail="glint"]');
            if (glint) timeline.fromTo(glint, { xPercent: -150, opacity: 0 }, {
              keyframes: [{ opacity: 0.8, duration: 0.12 }, { xPercent: 210, opacity: 0, duration: 0.7 }],
              ease: "power2.inOut", clearProps: "transform,opacity",
            }, at + 0.06);
          });
          continue;
        }
        if (kind === "surface") {
          timeline.fromTo(elements, { clipPath: "inset(0% 100% 0% 0% round 15px)", y: 8 }, {
            clipPath: "inset(0% 0% 0% 0% round 15px)", y: 0, duration: 0.72, clearProps: clean,
          }, 0.06);
          continue;
        }
        timeline.fromTo(elements, { x: kind === "heading" ? -14 : 0, y: kind === "toolbar" ? 8 : 0, autoAlpha: 0.45 }, {
          x: 0, y: 0, autoAlpha: 1, duration: 0.55, clearProps: clean,
        }, kind === "toolbar" ? 0.15 : 0);
      }
    });

    // Observe rendered blocks, not React data objects: theme/timer updates never replay entrances.
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(reveal); };
    const observer = new MutationObserver(schedule);
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-motion-view", "data-motion-ready"] });
    const onPreferenceChange = () => {
      if (reduced.matches) {
        [...active].forEach(timeline => { timeline.progress(1); timeline.kill(); });
        active.clear();
        schedule();
      }
    };
    reduced.addEventListener("change", onPreferenceChange);
    reveal();
    return () => {
      observer.disconnect();
      viewportObserver.disconnect();
      window.cancelAnimationFrame(frame);
      reduced.removeEventListener("change", onPreferenceChange);
      active.clear(); // useGSAP's context reverts all recorded timelines and inline transforms.
    };
  }, { scope: ref, dependencies: [viewport, lightweight], revertOnUpdate: true });

  return ref;
}
