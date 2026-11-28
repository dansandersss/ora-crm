# ORA CRM engineering audit — 28 November 2026

> Post-audit update: the owner approved the backend fixes and they have been applied. See [the applied-change record](backend-fixes-2026-11-28.md) for current deployment status and verification. The findings below describe the initial audit.

## Outcome and boundaries

Reviewed the existing Next.js workspace and connected Supabase project. Applied the local reliability/performance fixes below. Production database migrations and Edge Function deployments were **not applied** during this audit.

The source inventory contains 113 files across app, components, hooks and lib. Review covered the route/component structure, the shared theme and motion layers, loading/request lifecycles, staff authentication/profile/upload paths, dashboard, clients and wallets, sessions, content, statistics, More, notifications, and the database/API boundaries they depend on. Read-only backend inspection covered all 22 public tables, RLS, column grants, storage policies, constraints, indexes, exposed functions, relevant private functions and the four deployed Edge Functions.

This is a source and database inspection with targeted regression checks, not a complete penetration test or an assertion that every UI interaction and concurrent write has been exercised. Previous browser evidence in application-audit-2026-11-16.md is historical; it was not repeated or represented as new evidence here. Existing uncommitted work was preserved.

## Local changes applied

| Area | Change and reason |
| --- | --- |
| Countdown components | Added lib/clock.ts and hooks/useSharedClock.ts. Dashboard, station and client countdowns share one stable one-second clock instead of independent timers. Hidden tabs stop ticking and catch up when visible. |
| Paused/initial countdowns | Paused sessions do not count down as active. Dashboard timers retain their initial server value until the client clock is available and do not expire during that initial state. |
| Sessions and client lists | Refresh on notification activity, focus and visibility; retain fallback polling. Skip periodic requests while another is in flight. Sessions retain loaded cards during background refresh. |
| Dashboard requests | Refresh on focus/visibility/activity, skip overlapping automatic requests and invalidate stale results on cleanup. History requests also reject stale responses after filter changes/unmount. |
| Client profile | Silent periodic refresh updates detail/wallet without resetting loaded history pages. Mutations and activity explicitly refresh history. Refresh remains active when no session is running so externally started sessions appear. |
| Content images | Reuse signed image URLs for 45 minutes of their one-hour lifetime; sign new/expired paths only. Surface signed-image failures instead of silently showing missing images. |
| Content writes | New posts use insert rather than upsert, preserving the separate optimistic-concurrency path for edits. |
| Route protection | Added /profile to proxy-protected workspace routes. The server-side staff guard still applies independently. |
| Notifications | Bound the remembered event-ID set to the fetched 100 events. Existing unread/history behavior and local test notifications remain. |

No new direct product dependency or animation framework was added. Compatible development-tool updates advanced typescript-eslint from 8.72.2 to 8.74.0 and its nested minimatch to 11.0.9; this resolved the seven baseline moderate advisories without a forced top-level major upgrade. The existing branding, layout, dark-mode lighting, light-mode styling and reduced-motion system were retained. No quantified production speed or bandwidth improvement is claimed.

## Highest-priority unresolved findings

### P1 — Client PIN login does not persist failed attempts

Deployed public.login_with_pin inserts an unsuccessful auth_login_attempts row and then raises INVALID_CREDENTIALS in the same transaction. The exception rolls back the insert, so the subsequent five-failures-in-ten-minutes check cannot accumulate those failures through this path. ora-auth maps the exception to 401 but cannot restore the rolled-back record.

This conclusion comes from the deployed SQL/API definitions, not from attacking real accounts. Read-only inspection found six success rows and no failure rows; that count alone would not prove the defect. PostgreSQL documents exception rollback behavior in [PL/pgSQL control structures](https://www.postgresql.org/docs/current/plpgsql-control-structures.html#PLPGSQL-ERROR-TRAPPING).

Prepared, **not deployed**:

- audit-2026-11-28-pin-login-proposed.sql: additive service-role-only login_with_pin_v2 RPC. Failed credentials/lockout return an explicit outcome instead of raising after recording the failure. A phone-scoped transaction advisory lock serializes the limit check and update.
- audit-2026-11-28-ora-auth-index.ts.proposed: matching ora-auth source calling v2, preserving the public response contract and mapping rejection to 401 and lockout to 429.

The legacy RPC is retained to avoid breaking unknown consumers. Deploy the new RPC before the matching Edge Function. Inventory other legacy callers and retire/migrate them separately. Before production rollout, use disposable staging accounts to verify five committed failures, sixth-attempt lockout, concurrent attempts, successful login, expiry, inactive accounts and logout. The local mocked API checks verify response mapping, not PostgreSQL execution or a deployed end-to-end login.

### P1 — Mobile scheduled-session activation can overlap another booking

ora-api action activate-session checks ownership and scheduled status, then moves starts_at/ends_at to the current time without a station lock or overlap recheck. The inspected gaming_sessions constraints/triggers do not enforce interval exclusion. This can undo the protection used when CRM bookings are created.

Move activation into an atomic database operation that locks the device first, rechecks ownership/status/operational state and overlapping open intervals, then updates the session. Test against another active session, a future reservation and simultaneous activation/booking requests. No conflicting live booking was created for testing and this path was not deployed or silently changed.

### P2 — Mobile party joining can exceed capacity under concurrency

ora-api join-party counts joined/invited members and writes membership in separate requests. party_members has per-party/user uniqueness but no capacity-enforcing constraint/trigger; the relevant triggers update timestamps and send notifications. Two users can both pass the final-slot count.

Use a transaction that locks session_parties before checking and adding membership, preserving existing ownership/idempotency behavior. Also make party creation and host membership one transaction instead of relying on a later compensating delete. No live party was created during this audit.

### P2 — CRM extension and booking creation use inconsistent locks

CRM booking creation and prepaid flows lock the device; extend_crm_gaming_session currently locks only its session. Concurrent extension and booking can both pass overlap checks. The prepared general migration uses the same device-before-session lock order and rejects an expired active session instead of reviving it. This proposal has not been load-tested or deployed.

## Supabase checks and observations

- All **22 public tables** have RLS enabled. Seventeen no-policy notices primarily cover server-managed mobile/PIN/ledger data. Granting direct browser policies to silence them would weaken the current boundary.
- Inspected **104 constraints**. The checked session intervals, overlapping open station bookings, gaming-session/client relationships and notification-receipt relationships had no invalid/overlapping/orphaned rows. These checks do not prove every possible business invariant.
- Employees can update only their own first_name, last_name, phone and avatar_path columns. Role, status and ID cannot be changed through the authenticated profile-update grants. Pending registration sets reception/pending rather than trusting metadata for privileges.
- CRM data RPCs inspected enforce active-staff authorization, either directly or through guarded private functions. Public PIN/session RPCs are service-only; custom mobile tokens are hashed, checked for expiry/revocation and bound to an active user.
- Four deployed Edge Functions were reviewed: ora-auth, ora-api, ora-notifications and ora-profile. Gateway JWT verification is disabled because these endpoints implement custom PIN/session-token authentication; it is not evidence that their protected actions are anonymous. Customer-specific operations inspected bind queries to the user derived from that token.
- Staff avatars are private, own-folder scoped, WebP-only, with a 2 MiB bucket limit. The Next upload endpoint bounds input, checks decoded format/pixel limits, converts to 512px WebP, checks same origin and uses a profile version check.
- Customer avatars use a public 5 MiB bucket; this is the current mobile contract. Mobile avatar upload trusts declared MIME type and does not decode/re-encode content like the staff route. Consider equivalent content validation before broad rollout.
- Feed images are private; published, nonarchived post images have the intended public-read policy. Authenticated content writes remain active-staff guarded. Concurrent edits use updated_at checks.
- No health-advisor findings were returned. Security/performance advisor findings below remain live because the migration was not applied.

## General database proposal — approval required

Exact SQL: audit-2026-11-28-proposed.sql.

| Proposed change | Scope / review point |
| --- | --- |
| Four foreign-key indexes | crm_client_adjustments(session_id), crm_client_adjustments(staff_id), movie_nights(created_by), session_extension_requests(processed_by). Builds can briefly contend with writes. |
| Staff SELECT policy optimization | Evaluate auth.uid once per statement through a scalar subquery; retain self-only semantics. |
| Feed SELECT policy consolidation | Separate anonymous published reads from authenticated staff-or-published reads while preserving current visibility rules. |
| Narrow RPC execution grants | Remove unnecessary anonymous/PUBLIC access to four guarded dashboard RPCs and browser execution of the signup trigger function; retain required authenticated/service access. |
| Duplicate index removal | Remove uq_session_parties_open_session only; the inspected identical unique index uq_session_parties_open_per_session remains. No rows are deleted. |
| Dashboard history aggregate | Add guarded private aggregate and public invoker wrapper, returning five counts instead of downloading history. Frontend is deliberately not switched to an undeployed RPC. |
| Session extension | Standardize device/session lock order and reject expired active sessions, as described above. |

Automatic approval review rejected applying this migration because it changes persistent permissions and session behavior and removes a unique index. It was not retried through another mechanism. Review the SQL and take a restorable database backup before approved deployment; re-run advisors and authorization/concurrency checks after deployment. No production permission/index/session change should be inferred from the local code passing.

## Other findings and scale limits

- public.device_availability is an owner-executed view accessible to anon/authenticated. It exposes station inventory and derived availability, not customer names/phones. Supabase flags its RLS-bypassing execution. Confirm the mobile/public availability contract before converting to invoker security or revoking access; either can break legitimate consumers under current base-table policies. [Supabase view advisory](https://supabase.com/docs/guides/database/database-linter?lint=0010_security_definer_view).
- Auth leaked-password protection is disabled. Enabling it is a separate authentication configuration/plan decision; it was not changed.
- Baseline advisor counts: four missing FK indexes; one RLS initplan warning; one overlapping feed SELECT-policy warning; one duplicate index pair; six unused-index notices. Unused indexes were not removed merely because this small dataset has not exercised them.
- Six anonymous and 21 authenticated SECURITY DEFINER warnings require interpretation: guarded staff APIs are intentional, but unnecessary grants are narrowed in the proposal. This is not a claim that every definer function is unsafe or safe by declaration alone.
- Dashboard history counts still paginate/download complete historical records pending the aggregate migration and frontend adoption.
- Feed management loads all unarchived posts; mobile points/history routes also load ledger/history lists without pagination/aggregation. Default row limits can truncate balances/history at scale. Add server aggregates and stable pagination before those datasets exceed API limits.
- Cancelled editor uploads and concurrent mobile avatar replacements can leave unused storage objects. Use reference-aware retention/cleanup rather than deleting uncertain objects during an interrupted save.
- Mobile notification limit parsing should reject nonfinite/fractional values. This currently fails at the data request rather than producing a controlled 400.
- Reception/admin/owner share many staff permissions. Manager-only balances/content approval would need explicit business rules, not an inferred change.
- Statistics and session prices represent their existing data model; no historical receipts, opening hours or pause ledger was invented during optimization.

## Validation

| Check | Result |
| --- | --- |
| npm run lint | Passed after the CommonJS regression harness exemption was scoped to that script |
| npx tsc --noEmit | Passed |
| npm run build | Passed; route generation completed with the expected staff/API routes |
| node scripts/audit-regressions.cjs | Passed: shared-clock lifecycle/stability, hidden-tab pause/resume, feed parameter rejection, avatar authorization/origin rejection, proposed login API success/401/429 mapping |
| git diff --check | Passed |
| npm audit --omit=dev --json | No reported production dependency vulnerabilities |
| Full dependency audit | Final npm audit --json: zero findings at every severity; seven baseline moderate development-tool findings resolved |
| Database consistency checks | No violations in the relationships/intervals explicitly checked above |
| Production write journeys | Not exercised against real accounts, sessions, balances or published content |
| New visual/device matrix | Not performed in this audit; existing visuals were preserved in source |

No complete automated end-to-end suite is configured. Dedicated staging remains necessary for email confirmation/password reset, staff roles/status, image replacement, feed publish/archive, prepaid and cash flows, mobile activation/party concurrency and real-device accessibility. The proposed SQL has not been executed in a local PostgreSQL instance or on staging. No database certification or production readiness sign-off is implied.
