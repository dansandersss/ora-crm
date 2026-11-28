# ORA CRM application audit — 16 November 2026

## 1. Overall audit

Audited the existing WebStorm project at `/Users/danielsandrs/WebstormProjects/ora-crm` and its existing ORA Supabase project. No replacement project, new component system, or new dependency was introduced.

Scope included the route and component inventory, authentication helpers and confirmation redirects, staff layout and navigation, shared modal, dashboard queries and timers, client management/profile/wallet controls, session creation/management, feed editor and public API, statistics, validation utilities, CSS, package configuration, database access guards and advisor reports. Reviewed the relationships between the existing server layout, browser queries, RPCs, and RLS rather than treating working buttons as evidence of backend correctness.

The architecture is reasonably compact: Next App Router, React, Supabase SSR/browser clients, Tailwind/CSS, GSAP and existing form validation. Server layout checks active staff; database functions enforce access separately. Feature dialogs already reuse one Modal. Charts use existing SVG implementations; a chart dependency would add no clear value here.

This is an engineering audit with targeted fixes and representative browser verification, not certification that every possible input, device, backend outage, role, and concurrency scenario has been tested.

## 2. Issues found

| Finding | Outcome |
| --- | --- |
| Installed Next version triggered a security advisory and caused the baseline production build to exit unsuccessfully after compiling | Patched Next and matching lint configuration |
| High-severity Zod advisory | Patched Zod |
| Desktop sidebar consumed too much space on phones | Existing Sidebar now adapts to bottom navigation |
| Dashboard compact history exceeded the available width at 320px | Corrected grid minimum sizing; final main scroll width is 320px |
| Header could crowd long titles/date on narrow screens | Added wrapping and flexible minimum sizing |
| localStorage failure could break sidebar state | Added a safe in-memory fallback |
| Old responses could replace newer history, session-search, management or statistics state | Added or corrected request ordering guards |
| Dashboard interval requests ran while the page was hidden | Hidden-tab polling is skipped; periodic requests also skip while another is active |
| Session finish failure could escape the management dialog | Added caught errors, a visible alert and saving guard |
| Supabase errors are plain objects, so client error mapping lost meaningful messages | Fixed the error parser |
| AuthInput could discard caller-supplied descriptions | Preserved aria-describedby when no validation error replaces it |
| Client search had no explicit accessible name | Added an accessible name |
| More page was a heading with no account/sign-out control | Reused existing staff session helper, header and sign-out action |
| Confirmation next path accepted backslashes/control characters | Hardened the same path validator |
| Proxy only listed dashboard as a protected section | Listed all staff sections; server layout remains the authoritative check |
| Public feed unnecessarily passed through auth refresh | Skipped auth refresh for the public feed endpoint |
| Statistics export could remain enabled when the chosen interval was invalid | Disabled export in error states and guarded the export handler |
| Optional auth footer animation produced browser warnings | Only animate that element when it exists |

## 3. Improvements made

Changes stay inside the existing architecture. No new React components, hooks, modal variants or visual systems were added. The More route now renders useful account information instead of its placeholder. It uses the existing sign-out server action; no new authentication flow was built.

Updated Next and eslint-config-next to 16.4.6 and Zod to 4.6.6. Applied compatible dependency fixes and retained the lockfile. No forced major upgrades were used.

Phone navigation retains all six destinations, shows their labels, and reserves space above the bottom bar including the safe-area inset. Shared headers can wrap. Modal text controls use 16px on phones to avoid automatic input zoom. Existing reduced-motion support now also covers remaining CSS transitions/animations. Active-session header wrapping and button height improve narrow-screen/touch handling.

Manual dashboard refreshes remain possible during an existing request, with the newest response winning. Only periodic polling is coalesced; a refresh after a staff action is not silently discarded.

## 4. Performance and measured evidence

- Dashboard background interval requests are skipped when the document is hidden. Existing 8s/12s intervals remain; no claim of a measured real-world bandwidth percentage is made.
- Periodic dashboard requests do not start another interval fetch while a request is outstanding. Request sequencing prevents older manual requests from overwriting newer state.
- Public `/api/feed` does not need staff authentication refresh.
- No additional rendering library, chart library, or component abstraction was installed.
- Final production build completed successfully: compilation 542ms, TypeScript phase 1339ms, generation of 20 pages 382ms in the last local run. These are warm local build observations, not a production speed benchmark.
- Local unsigned API smoke check: public feed 200 in approximately 309ms; invalid parameter requests returned 400 in 4–5ms; protected routes returned 307 in 2–5ms. These are single samples and exclude real-world network conditions.
- No Lighthouse/Core Web Vitals, CPU-throttled performance profile, mobile GPU benchmark or large-dataset load test was performed. No bundle-size reduction or user-perceived speed percentage is claimed.

## 5. Responsive design verification

Production browser checks covered these seven staff views at **320, 390, 768, 1280 and 1440px**, with a 900px viewport height:

- Dashboard, with loaded session history.
- Sessions.
- Clients, with loaded client rows.
- A real client profile, including loaded history and wallet controls.
- Content.
- Statistics, with loaded result panels.
- More/account.

All 35 distinct combinations finished with document width matching viewport width and main scroll width matching its available width. The dashboard initially measured 364px scroll width inside a 320px main area; after the fix it measured 320px. Nine further checks covered registration, forgot-password and auth-error pages at 320/768/1440px without document overflow.

New-client, new-session and new-post dialogs were inspected at 320px. Their content width was 280px with no horizontal overflow. The long post form scrolls vertically inside the dialog. Its category/publication selects compute to cursor:pointer, 44px right padding and a 16px inset arrow. Browser-computed blur was confirmed: dashboard panels 20px, statistics panels 32px, shared dialog 36px.

These checks verify representative widths. They do not establish identical behavior on every physical device, orientation, browser engine, zoom level or virtual keyboard.

## 6. Functional testing

| Check | Result and boundary |
| --- | --- |
| `npm run lint` | Passed on final source |
| `npx tsc --noEmit` | Passed on final source |
| `npm run build` | Passed on final source |
| `git diff --check` | Passed |
| `npm audit --omit=dev` | Zero reported production vulnerabilities at audit time |
| Focused pure-function checks | 25 assertions passed for tariff boundaries/invalid durations, phone normalization/validation, password mismatch/invalid registration and safe confirmation redirects; run directly with TypeScript transpilation, without adding a test framework |
| Existing database test script | `docs/client-balance-actions.test.sql` passed: authorization, point credit/debit, duplicate retry, overspend rejection, prepaid credit/redemption, active extension, booking conflict, blocked account and API grants. All fixture records rolled back |
| Anonymous staff-page requests | Dashboard, clients, sessions, content, statistics and More all returned 307 redirects to login |
| Public feed | Returned 200 with posts/total/limit/offset. Current public total is zero; draft content was not published for testing |
| Feed bad parameters | Zero limit and an invalid category returned 400 |
| Client dialog | Empty required form submission stopped by validation; Escape closed dialog and restored focus to Client nou |
| Post editor | Opened at phone width; category/publication controls inspected; scheduling selection revealed its date field; closed without saving |
| Session editor | Gaming and movie-night forms opened and switched; available stations loaded; closed without creating a session |
| Client profile | Name, history prices/points, prepaid balance and disabled start control loaded; preset 30min selection exposed Confirmă; confirmation displayed the correct 25 MDL amount and prepaid effect; cancelled without applying |
| Statistics | Presets loaded; custom selection revealed dates; 30-day preset displayed 25 MDL, one session and 30min average from existing data |
| Account | More displayed current staff name, role, email and existing sign-out action |
| Browser diagnostics | No runtime errors observed in sampled navigation. Missing-footer animation warnings were found, fixed, rebuilt, and did not recur on the final auth-error visit |

The project has no configured JavaScript unit/integration test runner or complete automated end-to-end suite. Existing SQL assertions and focused direct checks do not replace one.

No real client balance, account status, live session or published post was deliberately changed for browser testing. Database test fixtures were transaction-scoped and rolled back. Some existing read RPCs intentionally expire elapsed sessions; that existing backend behavior was inspected, not rewritten.

## 7. Code quality

Reused the existing Modal, Sidebar, DashboardHeader, staff-session helper, sign-out action, pricing utility and Supabase clients. Existing feature-local forms retain ownership of their business rules. Avoided new dependencies and generic abstraction layers.

The codebase still has dense one-line feature files, repeated style strings and some overlapping client/profile RPC error mapping. These are maintainability concerns, but a broad formatting/extraction rewrite during reliability fixes would increase review risk without measured product benefit. The unusual firstName/lastName form-field naming is also inconsistent with the displayed Romanian labels, though the registration metadata mapping currently compensates for it.

## 8. Remaining issues and verification limits

### Database/security decisions

- **`public.device_availability` is an owner-executed view with anon/authenticated access.** The inspected definition exposes station identifiers, names, operational state and whether a session exists, not client names/phones. Supabase flags it because views can bypass underlying RLS. Confirm whether public station availability is an intended mobile-app contract before changing it to invoker security or revoking access. Blindly changing it could remove legitimate app functionality. [Supabase advisory](https://supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view).
- **Leaked password protection is disabled** according to the Auth advisor. Enabling it needs account/plan capability and an explicit authentication configuration change; it was not silently changed. [Supabase password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
- All **20 public tables have RLS enabled**. Seventeen no-policy notices largely reflect intentional server-managed tables; they are not a reason to grant public access.
- Advisor warnings about publicly located SECURITY DEFINER functions need interpretation. Inspected CRM functions have active-staff guards and scoped search paths; private wrapper functions delegate to guarded functions. Existing authorization tests passed. This is not a complete penetration test or proof that every function in the wider mobile backend is safe.
- Reception, admin and owner are all treated as active staff for many operations, including content. A manager-only approval policy would require a business decision and coordinated database/UI changes.

### Scale/data limitations

- Dashboard history counts currently download history pages to calculate totals. Replace with a server aggregate when dataset/load measurements justify it.
- Feed management loads the unarchived list without server pagination; default API row limits will matter as content grows. Cancelled or removed uploads can leave unreferenced storage objects; cleanup needs a retention policy rather than deleting files during uncertain saves.
- Performance advisor reported four missing foreign-key indexes, one per-row auth RLS evaluation, one pair of duplicate session-party indexes, five unused-index notices and overlapping public/staff feed SELECT policies. No indexes were blindly removed and no access policies were collapsed without load/consumer testing. [Advisor reference](https://supabase.com/docs/guides/database/database-linter).
- Calculated session revenue and actual recorded payments are different measures. Older test sessions still have no recorded payments. The audit does not invent cash receipts.
- Occupancy uses calendar hours and enabled stations. Opening hours, historical station capacity and complete pause history are not tracked. Individual game titles are not tracked either.

### Tests still required before a production sign-off

- Fresh login, email confirmation, password-reset delivery/completion and pending/disabled staff journeys with dedicated accounts. Existing authenticated access was reused; real passwords/accounts were not changed.
- Actual publish/edit/archive/upload flows using designated disposable content and storage; a public nonempty feed/image consumer check.
- Full lifecycle creation/finish/prepaid start through the UI against disposable clients/stations, including simultaneous employees and interrupted-network retries. SQL rollback tests cover important balance rules but not every UI/write integration.
- Manual custom calendar selection was inspected, but a complete cross-browser date-entry/export workflow was not established; native date-entry automation did not provide reliable evidence of a refreshed custom result. Preset statistics did refresh correctly.
- Actual CSV file contents/download integration, every pagination/filter boundary, sign-out submission, full screen-reader behavior, contrast measurements, virtual keyboard behavior and real iOS/Android/Safari/Firefox testing.
- Seven moderate transitive development-tool vulnerabilities remain in the linting dependency tree. Production audit is clean; resolving these should use compatible upstream releases rather than a forced major dependency override.

## 9. Final assessment

The application is healthier and ready for continued development: compatible security patches are applied, required source checks pass, narrow layouts are materially improved, the shared design is preserved, key balance rules passed rollback tests and sampled production pages load correctly.

It would be inaccurate to label the entire product fully production-certified. The database view/Auth configuration decisions, remaining development-tool advisories, scale limits and untested live-write/cross-browser journeys above remain explicit follow-up work. No claim is made that every button or every possible failure has been exercised.
