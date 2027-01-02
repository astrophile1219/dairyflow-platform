# DairyFlow in action

These screenshots came from the running application in Chrome on 31 December 2026. The test centres used **synthetic farmers, isolated MySQL databases and simulated SMS**. No client data or live messages were used.

## From a milk reading to a farmer’s balance

The [seven-day dashboard](overview.png) shows 514 L collected in the morning and 392 L in the evening. Together they account for **906 L** across six farmers.

In the [demo](../../README.md#setup), select **Record milk**, enter farmer ID `2`, choose **Cow** and use the readings below. The approved rate was ₹38/L. Saving once created one ₹380 credit and raised the balance from ₹6,591 to ₹6,971. The starting balance depends on the sample deliveries available when the demo starts.

| Before saving | Saved receipt |
| --- | --- |
| ![Collection entry showing 10 litres, 4.5% FAT, 8.5% SNF and ₹38 per litre](entry.png) | ![Receipt for the same farmer showing the ₹380 credit and ₹6,971 balance](collection.png) |

## Offline entry and payment receipts

The [connectivity test](../../frontend/tests/connectivity.mjs) disconnected the browser and queued a 2 L delivery. After reconnection, it checked that the delivery appeared exactly once. The [payment test](../../frontend/tests/payment-receipts.mjs) verified individual and batch receipts, three languages and PDF page counts in a separate scenario.

| Offline queue on mobile | Marathi payment preview |
| --- | --- |
| <img src="offline.png" width="195" alt="One 2 L delivery pending synchronization"> | <img src="payment-mr.png" width="620" alt="Morning and evening collections with net payable of ₹9,045.22"> |

## Verification results

| Scope | Observed result |
| --- | --- |
| [Java tests](../../backend/src/test/java/com/dipak/dairyflow/) | 19 passed with MySQL, including the mocked SMSGate client and worker. |
| [Frontend tests](../../frontend/tests/) | Vite production build succeeded and 17 Node tests passed. |
| [Browser workflows](../../.github/workflows/verify.yml) | All 13 scripts passed locally, including admin and operator access, offline recovery, attendance, reversals and statement exports. |
| [Restart check](../../frontend/tests/mysql-persistence.mjs) | A separate run retained 10 L, ₹380 earnings, a ₹150 payment, ₹230 outstanding and one simulated Marathi receipt after an API restart. |
| [SMS retry check](../../frontend/tests/sms-retries.mjs) | A simulated outage exercised manual retry, bulk retry and automatic recovery without additional collections. |

The Java, restart and retry results come from the last backend verification on the same date. The documentation review reran the frontend build, Node tests and 13 browser workflows. It validated the Compose configuration and ran the services directly on Windows. These checks cover local behaviour. Public hosting and carrier delivery require separate verification.

### Attendance search regression · 2 January 2027

On a disposable MySQL centre, searching for `41` matched farmer ID `41` and a second pending farmer whose mobile contained those digits. The [attendance workflow](../../frontend/tests/attendance-flow.mjs) passed with the same collision in UTC after switching to the full test ID `ATT-41`. It also passed with the original setup scripts in India time. Both runs used Windows and Chrome. A hosted Linux run remains to be verified.

### Collections layout · 2 January 2027

At a 320 px viewport, Linux Chrome measured 272 px of content in the original 260 px grid. The shift controls exceeded their 126 px column. With flexible columns the grid measured 260 px with no overflow. The [responsive test](../../frontend/tests/responsive.mjs) now checks wider labels at 320 px and covers 12 pages at 10 widths from 320 to 1920 px.

All 17 Node tests and 13 browser workflows passed on Windows and in local Linux Docker with Node 24, Chrome, Nginx, Spring Boot and MySQL 8. The Linux rerun passed after the operator sign-in test began waiting for the attendance dashboard to load before counting its controls.

The Docker build passed 17 Java tests and skipped two optional MySQL-specific tests. A separate run with isolated MySQL databases passed all 19 Java tests with no skips. A hosted GitHub Actions run remains unverified.

## Reproduce the checks

From the project root with Java 25, Maven and Node.js 24 installed, run the following commands.

```sh
mvn -f backend/pom.xml test
npm --prefix frontend ci
node --test frontend/tests/*.test.mjs
```

The default Java test profile uses H2 and skips two MySQL checks. Use a fresh disposable schema for the [MySQL tests](../../backend/README.md). Browser tests **write and reverse transactions**. Use the [CI workflow](../../.github/workflows/verify.yml) on a disposable centre with seeded demo data. It lists the browser prerequisites, test variables and script order. Set `DAIRY_TEST_ARTIFACTS` to a private output directory to retain captures.

### Restart check

Use a **different, empty test database** without sample data. On Windows, start `.\backend\Start-WithMySql.ps1 -PromptForConnection -FirstAdmin -WithFrontend -SimulateSms` after the [local build](../local-windows.md). Set `DAIRY_TEST_URL`, `DAIRY_TEST_EMAIL`, `DAIRY_TEST_PASSWORD` and `DAIRY_TEST_MARATHI=true` in a separate test terminal. Keep credentials private.

1. Run `node frontend/tests/mysql-persistence.mjs save`.
2. Stop and restart the same test centre without `-FirstAdmin`, keeping `-PromptForConnection` and `-SimulateSms`.
3. Run `node frontend/tests/mysql-persistence.mjs verify` in the test terminal.
