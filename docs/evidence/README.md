# Local release verification

## SMSGate modes and outbox recovery, 28 December 2026

- Used a separate loopback MySQL 8.0.44 test service and synthetic users. Flyway upgraded a V23 centre to V24 and also initialized a fresh centre. The client database was untouched.
- Java 25 Maven package with the three `DAIRY_SMS_TEST_*` connection values for isolated MySQL passed 20 tests with zero skips. Mocked clients exercised Local device and SIM lookup, an already sent ID, Cloud device selection, Marathi payload and provider reports. MySQL tests covered encrypted profiles and switching back, URL change password checks, stale revisions, a 25-hour outage, an interrupted claim, consent, pausing, retry counts, duplicate retry clicks, terminal failure, delivery history and manual resolution.
- The React production build passed and all 17 Node tests passed. Vite emitted the existing lucide-react module directive warnings.
- Chrome ran `frontend/tests/sms-settings.mjs` against the setup-only API. The test read real setup metadata, intercepted credential tests and saves, and checked separate field values and password clearing. No external provider was activated.
- On a fresh simulated centre, ran `frontend/tests/mysql-persistence.mjs save` and `verify` across a Java restart with `DAIRY_TEST_MARATHI=true`. The 10 L credit of ₹380, payment of ₹150, ₹230 balance, consent and one Marathi receipt persisted. The `sms.mjs` browser flow passed for both roles, including suppressed receipts and request replay.
- Ran `frontend/tests/sms-retries.mjs` under the demo profile with `DAIRY_MOCK_FAIL=true`. Operator access to gateway settings returned 403. Two failed receipts retained two ledger entries and the correct balance. History, Retry and Retry All passed. Restarted with the failure flag removed and ran `sms-retries.mjs verify`. Both recovered automatically without re-entering milk.
- Still to check with the owner before live use are the actual Local and Cloud credentials, phone routing, SIM service, delivery reports and receipt appearance on a consenting handset. No live SMS or deployment occurred.

## Windows Cloud configuration check, 28 December 2026

The custom MySQL launcher supports separate setup and live modes. The Java 25 package and React production build passed. A second test run against isolated MySQL passed all 19 backend tests with zero skips, including verification that setup mode can read encrypted settings but cannot select a sending gateway. All 16 Node tests passed. The preview returned HTTP 200 on port 5173. No automated tests were run against the operator's database. Actual Cloud account verification and device delivery require the owner's phone and credentials.

## Phase 1, 28 December 2026

See [Oracle installation and staged activation](../deployment/oracle.md). This run used a separate loopback MySQL 8.0.44 test instance and synthetic records. No cloud account, provider activation, text message, or production deployment was involved.

| Area | Evidence |
|---|---|
| Builds | Java 25 package succeeded. All 19 Maven tests passed with zero skips, including MySQL outbox and configuration tests. Vite production build and all 16 Node tests passed. |
| Cloud and authorization | Mock Spring HTTP transport verified the plural Cloud endpoints, device selection, SIM, UTF-8 Marathi body, queue acceptance, Sent, Delivered and Failed responses. SQL tracking advanced an accepted receipt to Sent then Delivered without increasing attempts. Admin, operator, CSRF and invalidated-session checks passed. Encrypted credentials reloaded from MySQL, stale updates were rejected and corrupted ciphertext disabled routing. |
| Browser | V22 upgraded to V23 with the existing synthetic balance of ₹230 and payment of ₹150 intact. Chrome used real admin sign-in and settings reads with mocked gateway test/save responses. Password cleared after save. No page overflow at 390 or 1280 pixels. |
| Fresh installation | A separate empty schema ran all migrations. With DAIRY_TEST_MARATHI=true the browser saved 10 L at ₹38/L and verified Marathi text and ₹380 at collection time. After payment of ₹150 and backend restart, the balance was ₹230 and one simulated SMS retained exactly one attempt. |
| Resilience | Stopped only test MySQL. The running API returned HTTP 503 and recovered after MySQL restarted. GPG-encrypted mysqldump decrypted into a separate empty schema and [reconciliation](../deployment/reconcile.sql) matched including all 23 migration versions. Temporary services stopped. |
| Deployment guide | Verified 34 local paths and syntax of 18 Bash blocks. No Linux host was provisioned. |

Pending before live use — Oracle region capacity, actual MySQL engine and TLS certificate compatibility, Linux service and timer installation, external alerts, independent backup transfer and recovery key custody, full VM reboot, public HTTPS, carrier approval and an owner-authorized Cloud receipt verified on the target handset. The browser mock cannot establish Cloud reachability, receipt timing, SMS segmentation or physical delivery.

## Phone outage review, 28 December 2026

All 16 backend tests passed on JDK 25 with no skips, including the expanded [SMS worker test](../../backend/src/test/java/com/dipak/authapp/dairy/LiveSmsWorkerTest.java) against isolated MySQL 8.0.44 and a mocked gateway. A replacement worker accepted a retry on attempt two. A simulated 25-hour-old job with another offline failure became Failed. An expired Sending claim became Unknown without contacting the gateway again. The latter two retained their collection amounts and balances. The test advanced database timestamps and recreated the worker in a rollback-only transaction. It did not wait a day or reboot a phone.

The [outbox check](../deployment/sms-queue.sql) returned five zeros on the isolated centre. Synthetic rows returned two waiting, one delayed, one expired claim, one Unknown and one Failed. No application runtime changes or live sends. Hosted networking, locked-screen operation, reboot, delivery and recovery still require staging at the client site.

## Deployment readiness rehearsal, 27 December 2026

See the [deployment runbook](../deployment/README.md). This was a local rehearsal using an isolated build, a separate MySQL 8.0.44 test instance and synthetic records. The existing centre and its database were left running. The temporary test services have been stopped.

| Check | Observed result |
|---|---|
| Build and tests | OpenJDK 25.0.1, Spring Boot 4.2.0. Maven packaged the JAR. The database-enabled run passed 16 tests with no skips. The Vite production build succeeded and all 16 Node tests passed. Local Node was 23.7.0. Repeat on the CI Node 24 runtime from a clean lockfile install. |
| Browser restart | The [persistence workflow](../../frontend/tests/mysql-persistence.mjs) ran save and verify in separate Chrome sessions across an actual API stop and start against the same test database. All 22 Flyway versions applied on a fresh schema without demo fixtures. The first admin signed in after restart without bootstrap variables. Settings, farmer 01, consent, chart, 10 L at ₹38/L, ₹380 credit, ₹150 payment, ₹230 outstanding and one simulated receipt with one attempt persisted. |
| Backup recovery | A logical MySQL dump restored into a separate empty schema. [Read-only reconciliation](../deployment/reconcile.sql) matched migration, account, farmer, consent, chart, settings, ledger, audit and notice results. Zero balance mismatches and zero missing collection notices. |
| Production profile | The packaged API started on loopback HTTPS against the restored schema using a restricted DML login with Flyway and live SMS off. A CSRF-protected login succeeded, the session cookie had Secure, HttpOnly and SameSite=Lax, and the authenticated workspace showed both entries, the signed payment and the ₹230 balance. This check used a temporary self-signed HTTPS certificate with the local test client bypassing certificate trust and encrypted MySQL with sslMode=REQUIRED. Public and database identity validation still need staging. |
| Authorized live SMS | The owner authorized one synthetic test. The protected Local Server device check passed. The application receipt renderer and Android gateway adapter sent one test on SIM 1. The gateway reported Accepted and the owner confirmed receipt on the handset. The test ran outside the collection ledger and outbox. The saved-collection workflow above used simulation. No recipient number, login or gateway address is included here. |
| Guide | Checked 18 local links and Bash syntax for 12 command blocks. The Caddy, systemd and VPN examples still require a Linux staging host. |

Outstanding before client acceptance — clean release CI including both roles, target MySQL 8.4 migration, real domain and CA checks, managed point-in-time restore, load test, host reboot and rollback, private phone routing and a separately approved hosted collection-to-handset test. No public deployment, production provider activation or client data transfer was performed.

## Printable payment receipts, 26 December 2026

- Tested on a separate MySQL schema with synthetic records and simulated delivery. No production centre data or settings were changed. Receipt generation reuses the existing read-only statement API.
- The frontend build passed, as did 16 Node tests, 16 Maven tests and 13 Chrome workflows including the new receipt workflow. The new tests exercise both roles, invalid ranges, duplicate shift deliveries, reversals, credits, deductions, excluded rows, settlement reconciliation and negative balances.
- For the final 10-day batch, both the downloaded PDF and Chrome print-to-PDF contained 22 A4 landscape pages for 22 farmers. The test checked farmer identity and page order in the print layout. Single-farmer Marathi and operator English downloads had one page each. A 31-day Kannada download had two pages and one settlement summary.
- Inspected rendered PDFs, the desktop dialog and the 360-pixel mobile layout. One test receipt showed 204.80 litres, ₹9,062.22 earned, ₹12.00 paid and ₹5.00 deducted, leaving ₹9,045.22. Poppler reported local font warnings for Symbol and ArialUnicode. The rendered labels and amount were legible.
- Browser printing was captured with Chrome's PDF renderer. Physical printer margins, paper feed and duplex options remain untested.

## V22 farmer IDs and custom MySQL, 26 December 2026

- The interactive launcher started the Java 25 backend with owner-entered credentials and simulated delivery. Confirmed established connections from that process to local MySQL on 3306, HTTP 200 on 5173, the updated farmer form and healthy proxied API. No test farmers or ledger entries were posted to the owner's centre.
- An isolated MySQL schema applied all 22 migrations. In a temporary table the V22 update mapped `F001`, `F020` and `F0125` to `01`, `20` and `125`, leaving `F100` and `ABC` intact. Previously padded single digits retain their zero.
- The backend package and Vite build succeeded. All 16 Maven tests passed with the MySQL worker test enabled and the Android gateway mocked. All 13 Node tests passed.
- All 12 browser workflows passed against the synthetic centre, including admin and operator registration, pricing, attendance, payments, offline recovery, statements, consent and automatic simulated SMS. After a partial search matched two rows, the export test was scoped to the exact selected code and passed for both roles. The added ID workflow checked `01`, `001`, `Ab-20` and a deliberately typed `F023` after reload and during collection lookup.
- The owner's handset, active SIM and carrier delivery have not been tested. No live provider was enabled. Simulated outcomes are recorded in MySQL and do not become live jobs.

## V21 fresh MySQL centre and restart, 24 December 2026

- The Windows launcher provisioned a separate MySQL centre on 33317. After a backend restart, browser login and sign-out succeeded. MySQL showed 21 migrations, one user and zero farmers, journal entries, charts and receipts. The previous MySQL directory on 33316 was left intact. The interactive backend launcher also bootstrapped one administrator on a separately created empty schema.
- On isolated MySQL with demo seeding off, the persistence test saved centre settings, one approved cow rate, synthetic farmer F001 with consent and a 10 L browser collection at 4.5% FAT and 8.5% SNF. The ₹38/L rate yielded ₹380. A ₹150 payment left ₹230 outstanding. One SMS job reached Simulated in one attempt.
- Restarted the API against the same schema without first-admin variables. A new Chrome session signed in and verified all of the above including the SMS reference and heading. Checksums of account, role, settings, farmer, chart, rate, journal, notice and migration history tables matched across restart.
- An unreachable MySQL destination on 33319 failed startup with SQL state 08S01 and a destination-specific error. No fallback database was used.
- Maven package passed 15 tests. The separate MySQL worker test with mocked delivery passed. Vite built, 13 Node tests passed and 11 browser workflows passed in an isolated fixture centre, including offline queue separation across databases.
- Verification services stopped. No databases cleared, live SMS sent or production deployment performed. The managed centre runs with live delivery disabled. Docker startup and real carrier delivery remain unverified.

## V20 receipts, farmer mobile reuse and litre-only entry, 23 December 2026

- Java 25 Maven package passed with 14 tests. The separate MySQL dispatch test passed on a disposable V20 centre. Vite built successfully and all 13 frontend unit tests passed.
- All 11 synthetic browser workflows passed. The SMS test was rerun after updating the old weight assertion and waiting for the Settings save response. It checked both roles with different profile names, the configured heading, collection time, quality, litres, approved rate, amount, balance and administrator sign-off. Java tests matched the two-column example and covered Kannada, Marathi and legacy weight omission.
- Both online and offline collection forms saved without a weight input. Offline replay created one journal event. A replacement farmer reused the deleted profile's number with a new ID and zero balance. The original five ledger entries stayed linked to their original farmer. Duplicate attempts against both inactive and active replacements returned 409.
- Verified a Windows-encrypted backup before upgrading the local development centre from V19 to V20. Farmer data and checksums for the ledger, notices, rates, charts, accounts, role assignments and settings matched. The updated frontend and proxied API responded. The existing SMS mode was preserved. No live test SMS was sent. Actual handset spacing and multipart delivery remain unverified.

## SMSGate authentication and uncertain receipts, 23 December 2026

- The configured phone initially timed out. Once reachable, unauthenticated health returned 200 while protected device and message requests returned 401. Health alone was insufficient. The original POST outcomes cannot be inferred from later authentication errors.
- The patched configuration check rejected the invalid login. A loopback simulator verified rejection with public health success and acceptance with correct credentials and an active SIM. The Java gateway tests covered fixed-length UTF-8, blocked submissions after denied or mismatched lookup, existing ID reuse, 404 followed by submission, rejection and ambiguous replies.
- Fourteen Maven tests passed, followed by the gated MySQL test against a disposable centre. Vite built and 13 frontend tests and 11 browser suites passed. An extra browser workflow simulated a phone storing a message but returning a server error. **Check status** first handled a rejected login and then reconciled the matching ID. Attempts stayed at one. Two consenting entries across both roles produced two mock submissions in total. No submission was made for the nonconsenting entry.
- The local development API and frontend were refreshed with the existing configuration. Health passed and receipt attempts, ledger, farmer and settings checks matched. No physical SMS was sent during verification. Correct device authentication and handset delivery remain to be verified by the owner.

## V19 Android SIM receipts, 22 December 2026

- Java 25 Maven package passed in an isolated workspace copy. Fourteen tests passed, including authenticated requests to a loopback SMSGate simulator, route validation, SIM selection, message text and ambiguous responses. The gated fifteenth test passed separately against disposable MySQL 8.0.44 with V19. It covered wrong SIM, retry and recovery, acceptance, uncertainty and withdrawn consent.
- The Vite production build and 13 frontend tests passed. All 11 Chrome suites passed on a fresh synthetic centre, including Admin and Operator saves, offline recovery, payments, idempotency, exports, mobile layouts and the demo SMS worker.
- An additional end-to-end check used a separate dev API with a loopback HTTP simulator and synthetic credentials. The Windows setup round-tripped an encrypted password. The API restart restored the parent environment. The read-only health check succeeded. Across three collections with replayed requests, both consenting submissions reached the simulator once on SIM 2. The third was suppressed without consent. Verified +91 recipient, request ID, saved receipt text and delivery-report request. The temporary centre was shut down and removed.
- Verified a Windows-encrypted backup of the local development database, then applied V19 with sending disabled. Before and after checks matched for farmer, journal, rate, settings, staff, role assignment and historical receipt data. The preview and proxied API health check passed on port 5173.
- Outstanding checks require owner approval, a carrier-approved route, the actual phone and a receiving handset. No carrier messages were sent and no production deployment was performed. See the [setup and acceptance steps](../android-sms.md).

## V18 collection confirmations, 21 December 2026

The Java 25 package passed 12 tests. The separate LiveSmsWorkerTest passed on a disposable MySQL centre using a mocked gateway. The frontend release build, 13 Node tests and all 11 Chrome workflows passed. An existing browser assertion expected the old SMS separator. The updated check also verifies the missing-weight wording, unit rate and earnings.

- Both staff roles retained collection, payment and export actions. Neither farmer profile offered a message composer. The existing authenticated messaging API was retained for compatibility.
- Chrome verified 12.5 litres and 12.835 kg on one receipt and rejected replay with a changed or omitted weight. The server rejected zero, negative, excessive and over-precise weights. Volume-only saves remained valid.
- After a simulated outage, the queued entry kept its 5.157 kg measurement and synchronized exactly once. Across all five measured test collections, the stored recipient matched the registered mobile and the confirmation matched the weight. Four eligible jobs simulated one dispatch each. One without consent made zero attempts.
- Synthetic examples checked the amount and updated balance separately. English, Kannada and Marathi formatting were covered. No live SMS was submitted. Provider configuration, owner approval and a handset delivery check remain outstanding.

- The running local centre was backed up and migrated to V18. The original data checksums across eight tables matched before and after migration. API health and the served JavaScript and CSS were verified.

## V17 automatic SMS and staff profiles, 20 December 2026

The Maven package passed ten Java tests on Java 25. The separate MySQL-backed LiveSmsWorkerTest passed using a mocked gateway. Fourteen Node tests and all eleven Chrome workflows passed. After the final receipt status changes, Vite built again and the SMS, connectivity and responsive workflows passed again at widths from 320 to 1920 pixels. The existing lucide-react directive warnings remain.

- A first isolated startup exposed a missing staff row for the demo importer. Fixed the lookup and verified startup and synthetic collections on MySQL 8.
- Checked Admin and Operator profile edits, invalid and mismatched numbers, session expiry, CSRF, registration, password visibility and validation while passwords were visible.
- Verified simulated receipts for both roles and after offline synchronization. Five eligible jobs had the expected recipient and sender snapshots with one attempt each. Two without consent had zero attempts. Legacy channel input still produced SMS and duplicate requests reused the same entry.
- The MySQL worker test verified accepted and uncertain outcomes, changed consent and duplicate prevention. The provider request test used mock HTTP responses. No live API request or handset delivery was tested.
- Verified an encrypted local backup, applied Flyway V17, checked the served assets and API health, and compared the original data across eight tables before and after restart. Checksums matched. Local live delivery remains disabled.

Owner approval, sender provisioning, destination routing and an authorized handset test remain outstanding before live activation. Automatic WhatsApp remains deferred.

## V16 farmer messaging and mobile numbers, 20 December 2026

[Device handoff](farmer-messaging.png) · [Dark mobile simulation](farmer-messaging-mobile.png)

The Java 25 Maven build passed 10 tests, the frontend passed 14 Node tests and Vite built successfully with the existing two lucide-react directive warnings. All ten Chrome workflows passed on an isolated MySQL centre with synthetic participants.

- Checked Add and Edit validation, invalid character entry, an oversized paste, short numbers, excess digits and formatted international input. Spring rejected invalid POST and PUT requests. The application retained leading zeros.
- Checked Admin WhatsApp and Operator SMS simulation, Unicode text, channel and consent controls, stale recipient rejection, duplicate keys, user isolation and logout. Checked 320 px dark mode and desktop light mode. Existing collection, payments, receipts, export, history, attendance and offline workflows passed.
- A mock provider verified both outbound formats, acceptance, rejection and a transport failure. In the provider-disabled dev profile, the two device actions became available after consent. The WhatsApp handoff was intercepted and the SMS URI tested without opening a device app.
- Verified a Windows-encrypted pre-upgrade backup, migration from V15 to V16, unchanged checksums for eight existing tables and healthy API and frontend assets after restart.

No real messages were sent or paid provider activated. Physical SMS and WhatsApp clients, actual delivery, account-specific sender requirements and provider billing remain unverified. Direct WhatsApp templates and delivery callbacks are outside this implementation.

## Farmer Excel and PDF statements, 20 December 2026

[Sample statement](farmer-statement.png) · [Mobile export dialog](farmer-export-mobile.png)

Java 25 Maven tests passed 8/8. Node tests passed 12/12. The Vite production build completed with two non-blocking lucide-react directive warnings. After updating the Excel library, npm audit reported zero known vulnerabilities. The final clean synthetic MySQL run passed all nine Chrome workflows, including offline recovery, which had timed out on an earlier run.

- The Add and Edit forms omitted Address. An edit preserved the existing address. Admin and Operator could export. Requests before login and after logout returned 401. A reversed date interval returned 400, and an unknown farmer returned 404.
- The synthetic farmer had 25 deliveries, one reversal, a payment and a deduction. The report retained the reversed delivery, counted 24 valid deliveries and showed 48 L, ₹1,538.40 earned, ₹10.25 paid and ₹1,527.15 outstanding.
- The one-day statement brought forward ₹68 and included the reversal against that earlier delivery. The end balance matched the full statement. An earlier end date excluded the later reversal. The response for an empty period had no entries.
- Both Excel workbooks and both two-page PDFs were parsed independently. Checked sheet counts, dates, prices, totals, payment amounts, PDF page IDs and exclusion of a second farmer's name and note. The workbook reader supplied a default base style and read the specified cell formats. Inspected the PDF layout and a 320 px export dialog.

The test used Chrome on Windows. Native Excel, physical printers, very large single-farmer histories and mobile browsers on physical devices remain untested. PDF cells needing script shaping use browser-rendered images. Use Excel when editable Unicode text is needed.

## V15 connectivity and queue, 20 December 2026

The final regression run used disposable MySQL centres, Java 25, a Vite production build and headless Chrome with synthetic Admin and Operator data. Flyway upgraded a V14 centre and applied all 15 migrations to a fresh centre. The Vite build completed with two non-blocking lucide-react directive warnings.

[Internet outage with local service](v15-queue-internet.png) · [Waiting delivery](v15-queue-pending.png) · [Mobile in dark mode](v15-queue-mobile.png)

| Check | Observed result |
| --- | --- |
| Automated suite | Maven passed 6 tests and Node passed 10. All 8 browser workflows passed in sequence, including registration, permissions, rates, receipt printing, Excel, attendance, payments, reports, history, recovery and connectivity. |
| Connectivity | The live public check returned HTTP 204. With the internet check blocked and the centre still responding, the badge changed to Offline while the browser still reported online. With just the centre blocked, the app queued the save on the device. |
| Replay | After a complete outage, the centre was restored without a browser online event. One POST and one matching journal entry were observed. Offline reload, a lost acknowledgment and a temporary server error also passed. |
| Presentation | Checked heading, hint and indicator alignment and overflow from 320 to 1440 px, including Kannada, Marathi and English on narrow screens. The broader layout suite passed through 1920 px. Verified light and dark modes. |
| Storage and reset | Denied IndexedDB access produced a storage warning. A simulated reset removed only retired items for the signed-in user before replay, retaining a newer item and the other user's queue. After a database reset rehearsal, a new registration received a fresh internal ID above the cutoff. |
| Windows centre | Verified an encrypted pre-reset dump by decrypting and comparing bytes. After the requested reset and restart, farmer records, pauses, type history, journal entries, receipt jobs and audit rows were empty. Account, membership, role, settings, chart, draft and rate checksums matched. The sign-in page loaded, the API returned 200 and the browser cached shell v5. Both temporary centres were removed. |

The external check measures reachability of the configured endpoint. A firewall may block that endpoint alone. Outage tests used browser network controls and request interception. Physical router disconnection, non-Chromium browsers and production deployment remain unverified. A disconnected browser must load the updated application and reconnect to the same centre and account to apply the reset to its own stored queue.

## Collection history, attendance and offline recovery, 20 December 2026

The clean run used Java 25, an isolated MySQL 8.0.44 centre, the Vite production build and headless Chrome. All 14 Flyway migrations applied to the empty centre. Browser workflows and screenshots used synthetic records and separate Admin and Operator accounts.

[Collection history](v14-history.png) · [Farmer details](v14-farmer.png) · [Mobile farmer details](v14-farmer-mobile.png)

| Check | Observed result |
| --- | --- |
| Build and automated tests | Maven package passed with 6 tests. All 10 frontend tests passed. Vite completed with two non-blocking lucide-react directive warnings. |
| Chrome workflows | All 7 passed, covering `verify`, `rates-and-themes`, `manual`, `attendance-flow`, `responsive`, `desk` and `history`. |
| History and access | Unauthenticated history returned 401 and invalid filters returned 400. Operator and Admin results agreed for yesterday's search. Checked 20-row pagination, next page, filtered totals and historical receipts. |
| Attendance | Two cow deliveries in the same morning totalled 6 litres. A dual-type farmer had one completed requirement out of two, with buffalo still pending. |
| Farmer account | Checked payments, an adjustment, outstanding balance, trend selection, return to the filtered directory and retention of events after farmer deletion. Payments are recorded on the account without assigning them to individual deliveries. |
| Offline recovery | Interrupted a save before acknowledgement, reloaded offline and confirmed one collection after reconnection. Also checked a lost response after commit, a 503 retry and Operator offline entry. |
| Layout | Checked 12 Admin routes at 320, 375, 430, 768, 1024, 1440 and 1920 px and Operator farmer details at 320, 390, 768 and 1440 px, including light and dark themes. |
| Local upgrade | Verified an encrypted pre-upgrade dump by decrypting and comparing the bytes. The existing centre applied V14. Checksums for 11 tables and the original farmer fields matched before and after. The local health check and frontend responded successfully. |

### Limits and outstanding checks

Attendance counts the applicable milk types separately for each shift. Unfulfilled requirements for today remain pending until the day closes in India. Earlier changes to registration types or inactive periods cannot be reconstructed where the old system kept no history.

Offline use requires an initial online sign-in and workspace load. Keep the same browser profile and account, reopen the application if closed and sign in again if the session expired. Historical queries need connectivity.

Before production rollout, check large-centre performance, especially the Admin workspace and long farmer histories, and test storage and reconnect behaviour on target physical devices and other browsers. Production deployment and real receipt delivery require owner confirmation. Only the local demo provider was used.

## Collection desk and access checks, 19 December 2026

The final run used an isolated MySQL 8.0.44 centre with synthetic data, Java 25, the Vite production build and headless Chrome. All 13 Flyway migrations ran on the fresh centre. Browser tests used the preview server and separate admin and operator accounts.

[Overview on desktop](desk-overview-1440.png) · [Overview on mobile](desk-overview-375.png) · [Report in dark mode](desk-report.png) · [Log filters](desk-filters.png) · [Compact receipt](desk-receipt.png)

| Check | Observed result |
|---|---|
| Maven package on an isolated source copy | 6 tests passed. No failures, errors or skips. |
| Node unit tests | 7 passed, including the four requested F0 suffix examples, dates, roster calculations and rate matrices. |
| Frontend build | Succeeded. Two non-blocking Lucide module directive warnings. |
| verify.mjs | Passed admin and operator registration with entered IDs, validation, receipts, retry protection, offline reload and automatic sync, balance and access checks. |
| rates-and-themes.mjs | Passed light and dark interaction checks, publishing, existing formula compatibility via API, removal of the pricing editor and density input, keyboard entry, print rendering, Excel download and journal confirmation. |
| manual.mjs | Passed manual entry with 93 shared rates, both shifts, stored totals, chart drafts, publication, export and cross-tab logout. |
| attendance-flow.mjs | Passed roster search, duplicate protection, repeated deliveries, reversals, active and inactive status, operator attendance and password rotation. A stale cached count observed on an early run was resolved by loading fresh data first while connected. |
| responsive.mjs | Passed dashboard totals and navigation through 12 admin routes at 320, 375, 430, 768, 1024, 1440 and 1920 pixels. |
| desk.mjs | Simulated a successful write with a lost response and then HTTP 503. Retrying used the same key and left one journal event. Verified operator offline save and automatic replay, both roles posting payments, operator roster and payment scope, denied admin endpoints, unauthenticated payment rejection, duplicate ID rejection, date filters, three report views and receipt opening. Deletion with a nonzero balance failed. After settlement the profile disappeared and all five journal events remained. |

The Windows development centre received V13 after an encrypted pre-migration dump was verified by decrypting it and comparing its bytes. The migration reported success, all 11 unchanged table checksums matched, the count and aggregate checksum across existing farmer fields matched and there were zero unexpected farmer code mappings. The UI proxy returned a healthy backend. The isolated browser tests did not write to the development centre.

Outstanding checks include a full backup restore, prolonged real network loss, real phones, printers, other browsers and production data volumes. Browser isolation and separate accounts matter because the offline queue uses persistent site storage. No production release or real messaging provider was activated.

## Earlier client readiness checks, 19 December 2026

All data-writing workflows used dedicated, disposable MySQL 8.0.44 centres. The two temporary stacks created for this run were stopped and removed. The Windows centre kept its data. Screenshots use synthetic entries.

[Desktop overview at 1440 px](overview-1440.png) · [Mobile overview at 375 px](overview-375.png)

| Check executed | Observed result |
|---|---|
| Java 25 Maven package on a clean source copy | Six tests passed, zero failures or skips. HTTP authentication checks used isolated H2. They included administrator and operator roles, anonymous access, CSRF, BCrypt verification, incorrect passwords, logout, an expired second session and successful sign-in with the new password. |
| Node unit tests | Five passed. The matrix cases covered invalid inputs, rounding and imports. Calendar tests covered Indian midnight, a leap day, year rollover, eligibility, repeat deliveries, reversals and an empty roster. |
| Vite build | Succeeded for the local app and isolated preview. Lucide emitted two non-blocking module directive warnings. The local HTML served the same main bundle as the final Chrome run. |
| Chrome · verify.mjs | Passed sign-in, navigation, mobile registration, validation, search, collection, pricing, idempotent replay, localized receipt, offline reload, synchronization, payment and access checks. |
| Chrome · rates-and-themes.mjs | Passed theme and field checks, chart drafts, publication, formulas, offline pricing, optional CLR, keyboard entry, print workflow, Excel download, multiple-delivery warning, shift summaries and ledger review. |
| Chrome · manual.mjs | Passed all 93 imported fixture prices, both milk types and shifts, persisted amounts, draft reload, matrix adjustment, Excel export, responsive dialogs and cross-tab sign-out. Practice was absent. |
| Chrome · attendance-flow.mjs | Passed mobile uniqueness conflict, invalid name rejection, pending-list search, replay of a request, two distinct deliveries in one shift, two reversals, restored balance, deactivation, reactivation and password change for a synthetic operator. The operator received no admin roster. |
| Chrome · responsive.mjs | Verified totals, percentages and volumes against the API across Today, 7 and 30 days. Visited all 11 administrator routes at 320, 375, 430, 768, 1024, 1440 and 1920 px. Checked page, panel and dialog width, tap-to-close, overlay click, Escape, menu selection, scrolling lock and the icon state. No unexpected console, page or HTTP errors on the final run. The initial signed-out session check returns 401 by design. |
| MySQL persistence | A test centre had 10 synthetic farmers, 59 journal entries, 3 users and zero collections missing a receipt job. After restarting MySQL and the API, checksums matched for nine tables, including accounts, memberships, rates, the journal and notices. Exactly one admin remained. |
| Local upgrade | The encrypted pre-V12 dump decrypted byte-for-byte. Flyway applied V12 and all 11 existing application tables kept their pre-upgrade checksums. The proxied health endpoint responded successfully after temporary services stopped. |

Intermediate runs exposed a case-sensitive module-resolution conflict, a decorative metric overhang and a missing favicon. These were fixed before the final successful run. Automated checks covered representative layouts in desktop Chrome, not every possible text length, browser engine or hardware device. A full restore, external MySQL cutover, independent security assessment, sustained load, physical printing, external messaging and deployment were not tested. See the [acceptance checklist](../release-review.md).

## Shared collection rates and field validation, 18 December 2026

- Java 25 Maven package passed all six tests. Three Node matrix tests and the Vite build passed. Vite reported non-blocking `use client` warnings from Lucide.
- Chrome used a separate MySQL centre with synthetic farmers. The general workflow covered registration, session handling, offline sync and retry safety. The rates and manual workflows were rerun after the final form changes. They checked draft persistence, publication, formulas, offline pricing, Excel export, receipts, ledger confirmation, practice isolation and responsive layouts at 320, 390, 768 and 1440 pixels.
- The manual workflow loaded and published the two sample matrices through Rate charts. It compared every effective price to the 84 cow and nine buffalo reference cells, ignoring a scheduled future version. On Collections it checked the highlighted rate, preview and persisted entry for each shift. For 10 L, cow at 4% FAT and 8.5% SNF yielded ₹41.75/L and ₹417.50. Buffalo at 6.5% FAT and 9.5% SNF yielded ₹58/L and ₹580. Both shifts agreed. Rate charts had no shift buttons.
- Invalid cases included missing required fields, digits in a farmer name, a numeric-only village, a short mobile number, four decimal places in litres, an unpriced pair, duplicate matrix headings and a nonnumeric chart filter.
- The requested local reset retained accounts and centre settings. The encrypted backup was decrypted for verification and table checksums were checked again before the reset. Flyway reached V11. The local centre had zero farmers, ledger entries, receipt jobs and drafts, and two charts effective 1 January 2026. A read-only Chrome check confirmed all 93 prices and both shifts without entering any farmer or saving a delivery.

The backup has not been restored into another database. Browser-local offline queues on existing devices were outside the database reset. Production deployment and real provider activation remain out of scope.

## Manual practice and editable rate matrices, 17 December 2026

The six Maven tests, three Node matrix tests and all three Chrome workflows passed locally. The browser runs used a separate MySQL centre seeded with synthetic data. No reference prices were published to the owner's centre.

- **Practice** used the 84 cow example cells from the reference image and nine fictional buffalo rates. At 3.5% FAT and 8.5% SNF, 10 L quoted ₹380. Changing the sample price to ₹39/L raised the preview to ₹390 and retained the first receipt at ₹380. A missing pair blocked saving. The buffalo example yielded ₹540 for 10 L. The practice run issued no write requests. Farmer balances, transaction IDs and rate rows matched before and after.
- **Rate management** rejected duplicate column headings and blocked publishing the previous values following a failed file import. A tab-separated import retained blank positions. A 2% adjustment changed ₹52.50 to ₹53.55 and Undo restored the price. Adding a row, saving and reopening a draft, publishing after review and quoting ₹300 for 5 L at ₹60/L passed. A read-only workbook check found numeric prices and empty cells at the expected coordinates. The reader applied its default style.
- **Access and recovery** checked signed-out and operator draft access (401 and 403), administrator draft editing, cross-tab sign-out, offline reload and sync, and payment retry handling. The UI was checked in Chrome at 320, 390, 768 and 1440 pixels with light and dark views.

The reference software's source and the centre's final prices were unavailable. No independent security audit, physical device test, desktop Excel rendering check or real provider activation was performed. Import accepts CSV, TSV and pasted Excel cells. Excel workbook download uses XLSX.

## Shift summaries, CLR and payment review, 17 December 2026

Both Chrome workflows ran on an isolated MySQL centre with synthetic farmers. The full workflow covered registration, a Marathi receipt with CLR 28.25, session handling, role checks and offline sync. Replaying an identical collection returned its original ID. Changing just CLR with the same key returned HTTP 409.

The expanded rate and theme workflow checked keyboard entry, a repeat warning, Save & print and reprinting. The two print requests produced one collection credit of ₹702.72 for 18.3 L at ₹38.40/L. A separate offline delivery retained CLR 27.5 after sync. A read-only XLSX check found the CLR heading, numeric readings and empty cells for unmeasured deliveries. The reader used its default workbook style.

Both shift summaries matched the posted volumes and amounts and opened the corresponding filter and entry shift. Editing a payment before confirmation created no entry. A ₹12 payment and a −₹5 adjustment reduced the balance by ₹17 in two entries. A simulated HTTP 503 during refresh after posting the adjustment and subsequent Retry produced no extra posting.

Overview and Collections fitted Chrome viewport widths of 320, 390, 768 and 1440 pixels. Chrome generated one 80 × 150 mm PDF page with the receipt text, including CLR, and no dashboard or navigation. Browser automation counted print calls with a stub. Physical printer output, analyzer connections, Excel desktop rendering and real message delivery remain untested.

All six Maven tests, the Vite build and Prettier checks passed. The local centre migrated from Flyway version 9 to 10, served the new frontend and passed its API health check. Test data stayed in the separate QA centre.

## Collection desk and Excel export, 16 December 2026

On a separate seeded MySQL instance, Chrome resolved a numeric farmer code and a full name. With the test centre’s formula, 3.4% fat and 8.7% SNF quoted ₹38.40/L. Saving 18.3 L posted ₹702.72 and the receipt was searchable after reload. A simulated workspace refresh failure after posting followed by **Retry** left exactly one new entry. The layout fitted widths of 320, 390, 768 and 1440 pixels in Chrome.

With a farmer filter applied, the administrator download contained all 50 saved collections across multiple dates and pages. The operator download matched the 14 collections for the centre day. A read-only XLSX check compared dates, times, farmer identifiers and names, litres, quality, stored prices, amounts, receipt numbers, status, chart versions and notes against the test records. The reader used its fallback default style. Excel desktop rendering was not tested.

All six Maven tests, the frontend release build, formatting, the full Chrome workflow and the expanded rate and collection workflow passed. The local preview served the updated release and the API health check passed.

## Original Windows release

On 11 December 2026, the Windows release ran on loopback with Spring Boot, MySQL and the built Vite frontend. Earlier verification used synthetic suppliers and test accounts. The local desk was subsequently emptied at the owner's request, with an encrypted recovery copy saved beforehand.

For the empty-centre check, Chrome signed in, published a cow morning rate of ₹38/L, registered a farmer, saved 10 L at 4.50% fat and 8.50% SNF, and recorded a ₹150 payment. The receipt showed ₹380 and the balance after reload was ₹230. The temporary records were removed. A database count found zero farmers, ledger entries, rates, charts, drafts, receipts and audit rows, with one staff account. A second browser sign-in after restarting the API confirmed the empty workspace.

| Check | Observed result |
| --- | --- |
| Maven package | Three JUnit tests passed, including the multi-step authentication integration test and mock dispatch retry tests. |
| Frontend release | Vite built the release bundle. Prettier checked the frontend source, browser scripts and configuration. |
| Chrome layout | The dashboard fitted widths of 390, 768, 1024 and 1440 pixels without page-level horizontal overflow. The browser checked that the trend contained visible bars. |
| Pricing and receipts | A 12.500 L cow collection at ₹38/L posted ₹475. The receipt used the farmer's Marathi preference. Changing the form language preserved the entered quantity. |
| Retry safety | Replaying a collection returned its original ID. Changing its quantity under the same key returned 409. An unavailable quality combination also returned 409. |
| Offline entry | A 10 L buffalo evening collection survived an offline page reload and synchronized for ₹550. The farmer had exactly two collection entries. |
| Payments | The two credits totalled ₹1,025. A ₹200 payment left ₹825. Replaying the payment kept the same balance. Reversing the payment restored ₹1,025. A second reversal under a new key returned 409. |
| Chart history | Publishing a future cow chart at ₹40/L preserved the ₹38/L snapshot on the earlier collection. Centre-day totals used calendar dates for the trend. |
| Permissions and session loss | The admin opened the management screens and created an operator. The operator could read the workspace. Admin audit and payment requests returned 403. Removing the browser session cookie returned the UI to sign-in and cleared its cached workspace. |
| Launch | The API health endpoint responded, the preview served the release bundle and the visible Chrome launcher reached the signed-in dashboard. |

## Cow and buffalo formulas, 16 December 2026

The checks used a separate MySQL database with synthetic suppliers, the demo provider and Chrome on Windows. The clean database applied Flyway migrations 1 through 9. All six Maven tests passed with JDK 25, including new tests for signed adjustments, half-paise rounding and invalid prices. Prettier passed. Vite built the release with two non-blocking Lucide module directive warnings.

| Check | Observed result |
| --- | --- |
| Formula setup | At 390 px, the administrator entered both formulas, reviewed them, returned to edit, confirmed and reloaded. The formulas appeared under Milk pricing. The editor fit the viewport. |
| Cow | With ₹40/L at 4% fat and 8% SNF, and increments of ₹0.50 and ₹0.20 per 0.1 point, 10 L quoted ₹380 at 4/7, ₹480 at 6/7 and ₹500 at 6/8. Both shifts showed ₹500 at 6/8. The evening entry saved ₹50/L, ₹500 and the measured readings on its receipt. |
| Buffalo | With ₹54/L at 6/8.5 and increments of ₹0.40 and ₹0.30, both shifts quoted ₹548.50 for 10 L at 6.25/8.45. Offline morning entry survived reload and synchronized at ₹54.85/L. The two new entries increased the balance by ₹1,048.50. |
| Synchronization check | The first browser check read the workspace too early. The test database contained the correct entry. The revised test waits for that farmer's synchronized entry and passed on rerun. |
| Regression checks | The main workflow passed, including exact chart pricing, retry safety, receipts, payments, reversals and session expiry. Formula publication returned 401 after logout and 403 as an operator. The chart and theme workflow passed, including exact chart drafts, duplicate time rejection, and both themes. |
| Local desk | Flyway upgraded version 8 to 9. The preview served the formula editor, the proxied health check passed and the launcher reached the signed-in dashboard. No example formulas were published to the local desk. |

The calculations above are test examples. The centre still needs its approved increments and base values. Browser verification covered Chrome only. Live messaging and production deployment remain untested.

## Chart publishing, 15 December 2026

Chrome reproduced the silent click with the launcher's default Playwright dialog handling. The valid Cow/Morning row `4.50,8.50,38.00` reached the native confirmation, which returned false. The browser sent zero chart requests. The previous browser test had automatically accepted every prompt.

The [updated browser check](../../frontend/tests/rates-and-themes.mjs) uses the launcher's default dialog handling. On a separate synthetic centre, **Publish version** opened the in-app review. **Edit** kept the draft, and **Confirm publish** sent one chart request. The saved version and ₹38/L price survived reload. A duplicate effective time displayed an error. Chrome also showed the review at 940 and 390 pixels wide, and Escape returned to the entered row without publishing.

The full Chrome workflow, all three Maven tests, the Vite production build and formatting checks passed. The local preview served the updated build and the API health check passed. Browser coverage was limited to Chrome.

## Rate charts and form controls, 11 December 2026

The Windows browser checks used a separate MySQL database and synthetic centre. Chrome saved a draft, restored its rows and effective time after reload, published it, and showed the new version and price. Duplicate fat/SNF rows and duplicate effective times produced distinct errors. A 10 L collection with 4.5% fat and 8.5% SNF showed ₹380 at ₹38/L. The form blocked saving for 6% fat and 8% SNF without an approved price, and reported when the collection predated the chart.

In light and dark mode, Chrome checked the search field's outer focus ring, standalone input focus, primary and secondary button hover, and native dropdown selection. The collection dialog fitted a 390-pixel viewport and respected reduced motion. Other browser engines were not exercised. The [rate and theme checks](../../frontend/tests/rates-and-themes.mjs), existing browser workflow, three Maven tests and frontend release build passed. The local dashboard served the release bundle, its API health check passed and Flyway reported migration 8 applied.

## Reproduce

The 11 December farmer-registration recheck reproduced Chrome rejecting a mobile number with a leading plus sign, spaces and a hyphen. After the form update, the browser workflow registered a synthetic farmer as an administrator with a formatted number and as an operator with a plain 10-digit number. Both records appeared in the directory after a page reload. The form displayed a validation message for a short number and a specific duplicate message when the same digits were submitted again. The duplicate check left exactly one matching record. The production frontend build and formatting checks passed.

Use the [setup and test commands](../../README.md). The end-to-end assertions are in [verify.mjs](../../frontend/tests/verify.mjs). Maven writes JUnit results to `backend/target/surefire-reports`. Browser verification regenerates screenshots under `.local/screenshots`.

[Desktop dashboard](dashboard-desktop.png) · [Mobile dashboard](dashboard-mobile.png)

## Release scope

The native Windows release was exercised on this machine. Docker Compose configuration validation passed. The Docker Desktop engine was stopped, so the container stack was not run locally. The GitHub Actions workflow is prepared for a repository run.

Live provider delivery, production hosting, native-speaker review of all translations, field usability timing and performance testing against a large dairy dataset remain open. A production rollout also needs HTTPS, backups and restore verification. The current workspace response loads the centre's records together, which suits this local release.
