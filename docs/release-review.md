# DairyFlow release review · 19 December 2026

The local build is ready for owner acceptance testing. No public deployment, transfer to a different MySQL server or external messaging was performed. See [verification evidence](evidence/README.md) and the [setup guide](../README.md).

## Collection desk update on 19 December 2026

V13 adds unique public farmer codes and a deletion timestamp. The migration preserves existing codes and journal links. Removing a zero-balance farmer hides the profile, keeps history and reserves the code and mobile. Inactive profiles can be reactivated. Only administrators can change existing profiles or delete them.

Both roles can post payments after review. Reports offer daily, per-farmer and individual views with a shared filtered dataset. Offline collection replay uses the original account, request key, collection time and approved chart. A lost response can be retried safely. The rate editor now exposes matrices only. The client omits the retired density reading and the server retains historical receipt snapshots.

## Operator-visible changes

| Finding | Implementation |
|---|---|
| Changing the time range only changed the trend | Today, Last 7 days and Last 30 days now drive volumes, value, milk breakdown, weighted quality, shift summaries, completion, recent entries and receipt status. Links carry the selected dates to the corresponding logs. Today shows the two shifts in the trend. |
| There was no list of missing deliveries | On Overview an administrator can open Collected or Pending under either shift. Search the dated list by name, code, date or mobile. Each row includes shift and status. Long lists are paginated. |
| The mobile menu lacked a visible close control | A three-line button transitions to an X. The drawer closes on a selection, second tap, outside tap, Escape or transition to desktop. Focus returns to the toggle. The main screen is inert and background scrolling is locked while open. |
| Tables and dialogs needed more room on phones | Updated card spacing, touch targets, dialog wrapping, table hover states, loading feedback and reduced-motion support. Ledger and receipt history are paginated. Ledger search also checks notes. |
| Report export could include payments or reversed entries | Report CSV uses the same unreversed milk rows as its summary. Ledger retains the complete event history. |
| A receipt waiting to be sent could outlive a reversal | A reversal now suppresses outstanding queued, failed and retrying jobs for the original entry within the transaction. Previously processed messages cannot be recalled. |
| The production-facing interface showed test data and mock controls | Practice and its routes, local examples, test IDs, sample loading, simulated login card and browser auto-login helper were removed. The 93 reference prices remain as test fixtures. Existing published charts remain in MySQL. |
| The regular runtime had no connected delivery provider | It now records printable receipts with dispatch suppressed. The simulated provider and synthetic seeder require explicit test configuration. No real SMS or WhatsApp provider is active. |

## Calculation and access rules

- Dates use Asia/Kolkata. Completion divides unique delivered farmer, day, shift and milk-type combinations by expected combinations. The two shifts are independent. Today stays open for the missed count until midnight.
- Eligibility starts on the registration date. V14 records milk-type changes from the effective day onward. Previously untracked registration changes cannot be recovered. V12 stores future pauses and starts an interval on migration day for anyone already inactive. On reactivation, excluded dates run from the start of the pause up to the day before reactivation. Earlier unrecorded gaps cannot be reconstructed.
- A second legitimate delivery retains its own receipt, value and volume. Attendance counts it once. The duplicate warning and UUID retry protection remain. Corrections are immutable journal reversals. Offline entries count after synchronization. Current headcount, outstanding balance and the local offline queue are snapshots.
- Both roles see the full collection log and individual farmer history. The default operator workspace contains today's deliveries, the operator’s own payments today and 30-day attendance and intake data. Detailed history endpoints omit staff emails, provider references and request keys.
- Authentication already used Spring Security, BCrypt and persistent accounts. The new password dialog checks the current password, validates the replacement and expires sessions for that user on the server. CSRF checks, protected endpoints, login throttling, session ID rotation and logout remain in place. Session state is local to one running server. The default session cookie requires HTTPS outside local development.

## Structure and file inventory

```text
dairyflow-platform/
  .env.example
  .gitignore
  .github/workflows/verify.yml
  Start-DairyFlow.ps1
  compose.yaml
  README.md
  backend/                  Spring Boot backend and Maven wrapper
    src/main/java/com/dipak/authapp/
      dairy/history/        HistoryRepository and WorkspaceRepository
    src/main/resources/db/migration/
    src/test/
    postman/
  frontend/
    public/
    src/
      app/                  Navigation and records
      collections/          Entry, filters, log and Excel
      farmers/              Registration, profile, summaries
      finance/              Payments, adjustments, reports
      overview/             Dashboard, roster and attendance rules
      rates/                Charts, matrix and pricing
      services/             HTTP, request state, durable queue
      shared/               Components, forms, dates, locale
      staff/                Settings, audit, password
    tests/
  docs/
    first-collection.md
    release-review.md
    evidence/
```

The Spring Boot build and Docker context live in `backend/`. The Java package and Maven artifact retain their existing names.

| Area | Important files |
|---|---|
| Added | `Attendance.jsx`, `attendanceRules.js`, `NavigationToggle.jsx`, `PasswordDialog.jsx`, `public/dairyflow.svg`, `PasswordChange.java`, `V12__farmer_eligibility.sql`, `.env.example` |
| Frontend updates | `Dashboard.jsx`, `main.jsx`, `style.css`, `locale.js`, `api.js`, `Records.jsx`, `Form.jsx`, `CollectionForm.jsx`, `FarmerForm.jsx`, `PaymentForm.jsx`, `CollectionLog.jsx`, `components.jsx`, `Settings.jsx`, `index.html`, `public/sw.js` |
| Backend updates | `application.yaml`, `AdminBootstrap.java`, `SecurityConfig.java`, `AuthController.java`, `AuthenticationService.java`, `UserRepository.java`, `User.java`, `DairyService.java`, `LedgerAdjustments.java` and the test-profile seeder and receipt worker/provider |
| Verification and launch | `AuthenticationIntegrationTest.java`, `attendance.test.mjs`, `attendance-flow.mjs`, `responsive.mjs`, `manual.mjs`, `verify.mjs`, `history.mjs`, `history.test.mjs`, `tests/referenceRates.js`, CI, Compose, Windows launcher and ignore rules |
| Removed | `Practice.jsx`, the client copy of `referenceRates.js`, `scripts/show-demo.mjs`, unused `RoleRequestDTO.java`, empty QA and production YAML placeholders, unused entity callbacks and orphaned styles |

## Owner acceptance and remaining checks

1. Review the [database choice and backup instructions](../README.md). Decide whether to transfer the existing centre or begin with an empty database. Confirm the retained prices against your approved sheet. Check the account and change its initial password.
2. Run one full day with representative staff and devices. Review the assumption that all active farmers are expected in both shifts and confirm the handling of historical inactive days.
3. Test physical phones, other browsers, printers and a realistic network interruption. The browser keeps a workspace snapshot in session storage for offline use and unsynchronized entries in IndexedDB. Use trusted, separate browser profiles. Finish synchronization before switching centres or clearing browser storage.
4. Test full-size historical data and backup restoration before launch. Attendance uses indexed date queries, sets and paginated lists. The admin workspace still transfers the complete journal and charts. This is a scaling limit for large centres. Evaluate server-side paging and export against the actual production volume. No production load or independent penetration test was conducted.
5. Before any public launch, configure HTTPS, secret storage, backups, monitoring, access review and infrastructure appropriate for one server or shared sessions. A real messaging provider needs integration, delivery confirmation and separate approval. Deployment requires the owner's explicit approval.
