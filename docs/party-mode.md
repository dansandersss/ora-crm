# Party mode

Completed and reverified 7 December 2026.

## CRM: add a prepaid customer on the host’s station

1. Open **Sessions → Gestionează sesiunea** on an active station.
2. Start Party mode if a group does not already exist.
3. In **Adaugă un client cu timp disponibil**, search by name or phone. The picker shows eligible customers and their prepaid minutes. Customers with no balance, blocked accounts, existing open sessions, or another active Party are excluded.
4. Select the customer and minutes. The form displays the exact deduction before **Adaugă pe [stație] · N min** becomes available.
5. Confirm the addition. The customer gets their own active timer on the **same physical station** as the host. No second station needs to be started. The selected minutes are deducted once from that customer’s balance, with the staff member recorded as the actor.

The allocation cannot exceed the prepaid balance or the host’s remaining session duration (rounded up to the next minute). The timer ends at the earlier of the allocated duration and the host’s end. The guest’s session has its own customer owner, history, notification and countdown, and references the host session instead of occupying another device. Shared sessions do not create an additional cash-session charge. Retrying the same request cannot debit twice.

The phone app’s existing authenticated session and Party endpoints return the guest’s own timer and the common group. The current-session query refreshes every five seconds while active; pull-to-refresh is also available.

## Managing the group

The session window shows the code, host and players, with actions to copy the code, remove a member, or close only the Party. Removing a player or closing only the group keeps existing allocated timers running. Ending/cancelling the host session also ends/cancels its shared-station sessions. Host pause/resume freezes/resumes their timers. Separate-station friends are unaffected by a shared host’s lifecycle changes. Independently extending a shared guest session is rejected.

For friends already playing on separate stations, the secondary **Sau conectează o sesiune deja pornită** option retains the existing membership-only flow and does not deduct more time. The mobile create-code/QR and join-code flow remains available. Mobile-created groups have four slots. Legacy CRM companion groups can share a single session/timer; the overview distinguishes shared-station groups from separate-station groups.

## Deployment

These migrations are deployed to the connected project:

- `20261129154049_crm_party_session_overview`: staff-only Party overview; source `crm-party-session-overview.sql`.
- `20261129162256_crm_party_management_controls`: create/add/remove/close controls; source `crm-party-controls.sql`.
- `20261129171215_crm_shared_station_prepaid_party`: eligible prepaid customers, atomic shared-station enrollment, host lifecycle synchronisation, zero additional cash charge; source `crm-prepaid-party.sql`.

Public CRM functions are invoker wrappers. Helpers with elevated database access live in the private schema and explicitly require an authenticated active CRM staff identity. Anonymous/customer access is denied. No public table permissions were widened. The existing Edge Function derives mobile customer identity from the ORA session token; there was no new mobile API deployment for shared sessions.

## Verification

- **23 isolated checks pass**, including actual create/add/remove/close transactions, balance deductions, retries, capacity, blocked/active customer exclusion, host duration limits, pause/resume and end propagation, and access restrictions.
- Two tests run the **actual mobile API handler** against the same isolated database: distinct host/guest authentication identities receive their own timers and the same Party; cross-customer session access is denied; finishing the host clears both active timers.
- The actual CRM form was reviewed with fictional preview data: customer/balance selection, excess-minute disabling, valid submission and success reset. The temporary preview route was removed.
- Production CRM build, TypeScript and lint checks pass. Mobile TypeScript and lint checks pass.
- Deployment presence was rechecked without modifying live accounts. No live customer balance, Party or gaming session was changed during final verification.

The two-identity API checks are **not physical-device testing**. For an actual phone check, sign into the host and guest accounts on separate phones, add the guest through CRM using the flow above, and verify both show the same station with their respective timers. This real addition uses the displayed prepaid minutes.

## Running checks

Install a pinned `@electric-sql/pglite` in a temporary folder (final verification used `0.6.2`), then run:

```sh
ORA_API_SOURCE=/absolute/path/to/ORA/supabase/functions/ora-api/index.ts \
ORA_PGLITE_MODULE=/absolute/path/to/temporary/node_modules/@electric-sql/pglite \
node tests/party-sessions.mjs
```

Omitting `ORA_API_SOURCE` runs the 21 database checks without the two mobile API integration checks. All fixture data exists only in memory; the tests never connect to Supabase.
