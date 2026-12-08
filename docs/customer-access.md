# Customer access: QR login and PIN recovery

Reception opens the customer’s quick summary in **Clienți** and presses **Acces în aplicație**. The same full-width button is also available in the full customer profile under **Acțiuni rapide**. Both open the same QR login / PIN recovery dialog without navigating away; closing it returns to the customer summary.

- **Conectare QR** signs the verified customer into their own account without changing the PIN.
- **Recuperare PIN** lets the verified customer choose and confirm a new four-digit PIN on their phone. The employee never chooses or sees that PIN. Completing recovery revokes the customer's old authentication sessions; gaming sessions, prepaid minutes and points are preserved.
- Confirm the identity of the customer present at reception, then generate the QR. The app's login screen has **Conectare cu QR de la recepție** and **Ai uitat codul?**. Both lead to the new access screen.
- Scan with the camera inside ORA. The QR is an ORA access payload, distinct from Expo's development QR and Party invitations. If the camera is unavailable, expand **Introducere manuală** in the CRM and paste/type the full code into the app, choosing the matching login/recovery option.
- A code lasts five minutes and works once. Generating another code invalidates the previous outstanding code for that customer. Expired, used, revoked and incorrect codes all return the same failure message. Blocked customers cannot use codes.

## Security and deployment

`docs/crm-customer-access.sql` is the source for the hosted `crm_customer_qr_access_and_pin_recovery` migration. Issuance is restricted to active reception/admin/owner staff, requires an authenticated staff identity and records that employee. A private RLS-protected table stores only SHA-256 hashes of cryptographically random 128-bit codes. Issuance is limited to five codes per customer per minute. QR images are generated locally, without an external QR service.

Only the `ora-auth` Edge service can redeem codes. Redemption locks the code and customer, checks purpose, expiry and consumption, and creates an ordinary 30-day ORA session atomically. Recovery hashes the new PIN with bcrypt and revokes older login sessions in the same transaction. Successful login/recovery resets consecutive failed-attempt counting without removing the attempt audit trail. Raw QR secrets and PINs are not logged or stored on the phone. The ordinary session token remains in encrypted native storage.

The mobile source for the deployed handler is `ORA/supabase/functions/ora-auth/index.ts`. Its existing custom-token authentication remains in place; customers do not receive Supabase service credentials. QR access requires no SMS provider.

## Verification

`tests/customer-access.mjs` exercises the real SQL and pgcrypto in isolated in-memory Postgres. Set `ORA_PGLITE_MODULE` to an installed `@electric-sql/pglite` directory. Set `ORA_AUTH_SOURCE` to the ORA handler path to include end-to-end handler checks. The 16 cases cover staff access, identity confirmation, private hashes, direct API denial, customer binding, PIN preservation, replay, replacement, expiry, purpose separation, invalid PIN rollback, recovery revocation, blocked customers, issuance limits, lockout recovery, and login/me/logout through the real handler.

`ORA/tests/auth-access.cjs` verifies phone formats and exact QR parsing plus restoration deduplication, preservation on network failures, stale-response protection, token expiry and logout cache cleanup. All tests use fictional accounts. Daniel's real PIN, balance and gaming session were not changed.

CRM production build and lint, mobile typecheck/lint and an iOS bundle export passed. Phone-sized recovery UI and the CRM dialog were visually checked. Physical camera scanning still requires a device smoke test.
