# Reusable GSAP block transitions

The Sessions page is the first consumer of `hooks/useBlockTransitions.ts`. It uses the installed GSAP and @gsap/react packages; no animation dependency or wrapper component was added.

## Apply to another page

```tsx
const motionRef = useBlockTransitions<HTMLDivElement>();

return <div ref={motionRef} data-motion-view={filter} data-motion-ready={!loading}>
  <div data-motion="heading" data-motion-key="heading">…</div>
  <section data-motion="surface" data-motion-key="overview">
    <div data-motion="metric" data-motion-key="revenue">
      <span data-motion-detail="icon">…</span>
      <strong>{revenue}</strong>
    </div>
  </section>
  <div data-motion="toolbar" data-motion-key="filters">…</div>
  {records.map(record => <article key={record.id} data-motion="card" data-motion-key={record.id}>
    <span aria-hidden="true" className="ora-motion-glint" data-motion-detail="glint" />
    …
  </article>)}
</div>;
```

Use stable business IDs as motion keys, not array positions. `data-motion-view` changes intentionally replay card entrances for a new filter. Loading/refetches with unchanged keys do not. New keys animate when their DOM elements arrive. Metrics wait for `data-motion-ready` so placeholders do not consume their entrance.

Optional `media` details settle with a short pan/scale; `icon` details use a small rotation/scale settle; `glint` adds the gold edge highlight. A parent with a glint should be positioned and clip overflow. Metrics animate the displayed text, without interpolating or inventing intermediate financial values.

## Behavior and safeguards

- Heading and toolbar establish the page, overview wipes into view, metrics roll into place, cards stagger with a shallow perspective settle and gold highlight.
- Most individual movements take 0.55–0.95 seconds; card starts are staggered by 90ms, capped at five stagger steps.
- Phone cards use less travel and no rotation. Hover remains stationary.
- Reduced-motion users receive the fully visible UI without entrances. Changing that preference during playback completes active timelines immediately.
- GSAP clears only its temporary transform/visibility/mask properties. Existing background blur is preserved.
- useGSAP scopes/reverts timelines. Mutation observers, media-query listeners and pending animation-frame callbacks are removed on unmount.
- Elements remain visible if JavaScript animation cannot run. Do not add CSS that hides all marked blocks by default.
- Remove a page's old CSS entrance animation before opting in to avoid two competing effects. Dialogs are excluded; their existing shared shell retains ownership of its motion.

## Verification for the Sessions pilot

Lint, TypeScript and production build passed. Browser checks confirmed perspective/mask motion during filtering, clean final transforms, preserved 28px glass blur, no replay after refresh/theme changes, and no phone overflow. A focused mocked lifecycle harness covered initial/new-record/filter entrances, stable-key refresh suppression, reduced-motion startup/change, and observer/listener cleanup. This is not a visual timing or physical-device performance benchmark.
