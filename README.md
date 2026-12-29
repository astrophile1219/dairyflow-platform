# DairyFlow

[Oracle Cloud Free Tier deployment and SMSGate Cloud](docs/deployment/oracle.md) · [Encrypted backup job](docs/deployment/backup.py) · [Shift checklist](docs/deployment/maharashtra.md)

Flyway V24 preserves encrypted gateway routing and adds a separate Local profile and SMS attempt history. See [gateway switching and recovery](docs/android-sms.md) for setup, Retry All and a simulated outage drill. Cloud mode is off by default. The existing Windows Local Server setup still works. Use the server-only settings in the Oracle guide to enable Cloud after approval. Run the disposable browser persistence test with `DAIRY_TEST_MARATHI=true` for both save and verify to check Marathi receipt snapshots.

DairyFlow records manual milk deliveries, applies approved FAT × SNF prices, issues receipts and maintains a farmer ledger. React and Vite live in `frontend/`. The Java 25 Spring Boot service, Maven wrapper, Flyway migrations and Postman collection live in `backend/`.

[Daily workflow](docs/first-collection.md) · [API and Postman](backend/README.md) · [Android SMS](docs/android-sms.md) · [Production deployment](docs/deployment/README.md) · [Test evidence](docs/evidence/README.md)

## Windows quick start

Open this folder in VS Code. Use PowerShell at the project root with JDK 25, MySQL Server 8.0 and Node.js 24 with npm. The launcher can locate JDK 25 under your Windows profile's `.jdks` folder. You can also pass `-JavaDirectory` and `-MysqlDirectory` for nonstandard installations. Use a terminal-local JDK path if Maven needs it.

Build both applications once and again after source changes. If Maven is unavailable, run `.\mvnw.cmd package` from `backend` instead of the first command.

```powershell
mvn.cmd -f backend/pom.xml package
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
.\Start-DairyFlow.ps1 -OpenDashboard
```

After the first build, only the last command is needed for normal starts. The API listens on 8888. The frontend at [http://127.0.0.1:5173](http://127.0.0.1:5173/) proxies `/api` to the backend. Test [API health](http://127.0.0.1:5173/api/v1/health). To restart only the API while keeping the centre data, use `.\Start-DairyFlow.ps1 -RestartApi`. Include the intended SMS switch on every API start.

### Database and first administrator

1. The Windows launcher automatically initializes a private MySQL instance at `jdbc:mysql://127.0.0.1:33317/dairyflow_centre`. No manual database creation or password entry is required for this path. MySQL files live in `.local\centre\mysql`. The previous `.local\mysql` instance on 33316 is separate. The launcher never imports or clears it.
2. The first start creates one enabled administrator. In a private PowerShell window run `.\Start-DairyFlow.ps1 -ShowLogin` to see the initial email and random password. Do not paste the output into chat, issue trackers or screenshots.
3. Sign in, select **Change password**, enter a new password of at least 12 characters and at most 72 UTF-8 bytes, then sign in again. **My profile** controls the administrator name. **Settings** controls the centre name. The original password shown by `-ShowLogin` cannot reset a changed password.
4. The ignored file `.local\centre\credentials.xml` stores Windows-encrypted secrets for this PC and Windows account. The generated admin credentials are passed to the backend only during initial setup. MySQL stores the password hash. Protect the entire directory, back up the database, and keep the credentials private. A database backup should include the complete schema and Flyway history. Never delete the directory to resolve startup problems.
5. The fresh centre has no demo farmers, prices, payments, collections or receipts. Publish approved prices before collecting milk. See [the first collection guide](docs/first-collection.md).

For separate development terminals, use the commands below after stopping any existing Vite preview on 5173. Avoid starting two servers on the same port.

```powershell
# Terminal 1, project root. Starts private MySQL and the API in the background.
.\Start-DairyFlow.ps1 -BackendOnly

# Terminal 2, project root. Starts Vite with live reload.
npm.cmd --prefix frontend run dev
```

The default API start disables live SMS. For a simulated outbox with no fixtures, use `.\Start-DairyFlow.ps1 -RestartApi -SimulateSms`. This still saves financial records to the selected database. Use the [Android setup guide](docs/android-sms.md) for owner-approved live sending. Simulated receipts never become live jobs.

## Use your own MySQL service instead

Use this path only if you want your own MySQL host, database or username. The managed launcher always uses its private instance. Stop the other DairyFlow API before switching. Finish any pending offline work on the original centre first and close stale tabs. Use separate browser profiles when working across centres.

1. **Create an empty database first** on your own MySQL 8 server. Pick a new name. A pre-existing name should produce an error. Do not drop a database to make the example succeed. For a local server, run the following in an administrator's MySQL client. Substitute a new password privately and restrict this account to the intended schema.

```sql
CREATE DATABASE dairyflow_db CHARACTER SET utf8mb4;
CREATE USER 'dairyflow_user'@'127.0.0.1' IDENTIFIED BY '<unique-database-password>';
GRANT ALL PRIVILEGES ON dairyflow_db.* TO 'dairyflow_user'@'127.0.0.1';
```

2. Start the backend in the first project-root terminal. Use the interactive prompts for the JDBC URL, MySQL account and password. This first run also prompts for the administrator email and a separate password. Password input is hidden. The launcher passes credentials only to its Java child. No machine or user environment settings are changed.

```powershell
.\backend\Start-WithMySql.ps1 -FirstAdmin
```

3. The backend reads [backend/src/main/resources/application.yaml](backend/src/main/resources/application.yaml). Keep its placeholders. The following values belong in the terminal prompts or equivalent backend process environment. For remote MySQL, use an appropriately secured JDBC connection with a trusted CA.

| Variable | Example value |
| --- | --- |
| `DB_URL` | `jdbc:mysql://127.0.0.1:3306/dairyflow_db?connectionTimeZone=UTC` |
| `DB_USERNAME` | `dairyflow_user` |
| `DB_PASSWORD` | `<unique-database-password>` |
| `ADMIN_EMAIL` | `<your-admin-email>` on the first run |
| `ADMIN_PASSWORD` | `<unique-admin-password>` on the first run |

4. Start the frontend in a second terminal with `npm.cmd --prefix frontend run dev`. Sign in using the administrator you created. For subsequent backend runs use `.\backend\Start-WithMySql.ps1` and enter the same three MySQL values. Press Enter for the displayed local URL and username if they match your setup. Supply `-JavaDirectory "$env:USERPROFILE\.jdks\openjdk-25.0.1"` if your default Java is older and this is your installed JDK 25. Add `-SimulateSms` to simulate receipts, or follow the [gateway instructions](docs/android-sms.md) to enable live SMS after approval. The custom launcher runs in the foreground. Stop it with Ctrl+C.
5. For direct Java deployment, inject those variables into the API process and run `java -jar backend/target/authapp-0.0.1-SNAPSHOT.jar`. Use `SPRING_PROFILES_ACTIVE=dev` for local loopback HTTP only. Remove the two admin variables after provisioning. Attempting to bootstrap a different administrator against a provisioned centre fails. No public signup can create the initial admin. The root `.env.example` is a reference, not a file Spring loads automatically. Never put secrets in Vite variables, the frontend, tracked configuration, command arguments or Git.

## Data and migrations

The [versioned migrations](backend/src/main/resources/db/migration/) run once per database through Flyway. Startup validates migration history and Hibernate mappings. V21 creates a persistent database identity. Subsequent starts keep the same identity and records. MySQL owns staff, farmers, consent, rates and drafts, collection and payment journal entries, balances, centre settings, receipt history and audit data. The balance comes from the ledger. H2 is test-only. Browser storage holds local preferences, session caches and temporarily unsynced work. The queue uses both staff email and database identity. Legacy unscoped items stay on the original device and cannot be safely replayed into a fresh centre.

Check the destination printed on startup. To verify a database without reading any passwords, run these queries in that database.

```sql
SELECT DATABASE(), VERSION();
SELECT version, success FROM flyway_schema_history ORDER BY installed_rank DESC LIMIT 1;
SELECT r.name, COUNT(*) FROM tbl_users u
JOIN user_roles ur ON ur.user_id = u.id
JOIN tbl_roles r ON r.id = ur.role_id
WHERE u.enabled = TRUE GROUP BY r.name;
SELECT COUNT(*) FROM dairy_farmer;
SELECT kind, COUNT(*), SUM(amount) FROM dairy_entry GROUP BY kind;
SELECT status, COUNT(*) FROM dairy_notice GROUP BY status;
```

## Troubleshooting

| Symptom | Check |
|---|---|
| Access denied | Test the same host, port and username with the MySQL CLI. Check the account's host grant and password. |
| Unknown database | Confirm the schema exists and its spelling matches the JDBC path. |
| Connection refused or timeout | Check the MySQL service and port. The bundled Windows instance uses 33317. Your own instance may use 3306. |
| Public key or TLS error | Verify the server identity, CA trust and hostname. Use a TLS connection for remote MySQL. |
| Flyway validation or DDL failure | Inspect the first failed version, schema permissions and migration history. Back up before changes. Avoid dropping tables or clearing history. |
| Port in use | Check `Get-NetTCPConnection -State Listen -LocalPort 5173,8888` and stop the verified old app before switching. |
| Login returns to sign-in | Check local dev profile, cookie settings and whether both requests use the same origin. A session expires after 30 minutes of inactivity. |
| Empty centre or missing prices | Check the JDBC database, role, effective date and exact FAT/SNF pair. Fresh databases require your own published prices. |

## Pricing and ledger

Admins and operators enter the complete farmer ID. DairyFlow saves it as typed, including leading zeros. Use 1 to 24 English letters, digits, hyphens or underscores, starting with a letter or digit. Codes must be unique. V22 removes the generated prefix from older numeric codes while preserving any remaining zeros and all internal financial links. For example, `F001` becomes `01`. Older single-digit entries were padded, so the original number of zeros cannot be recovered. Admins can set Active or Inactive and remove settled farmers from the directory. Deleted farmer IDs stay reserved and their financial history remains available. V20 lets another farmer register with a deleted profile’s mobile number. Active and inactive profiles still require unique numbers.

The Rate charts editor publishes exact FAT and SNF matrices for cow and buffalo milk. The API accepts up to three decimal places for litres and two for fat, SNF and price. The latest applicable version at collection time determines the rate. Previously approved formula versions continue to cover both shifts until superseded. It adds the signed fat and SNF differences from their bases, each multiplied by ten and by its rupee increment per 0.1 percentage point. Java uses `BigDecimal` and `HALF_UP` to round the combined price to paise, then rounds the price times litres to paise. A calculated price outside ₹0.01–₹999999.99 is rejected. Exact charts require a listed FAT and SNF pair. For legacy charts, the latest effective version for that milk type applies to both shifts, with the latest published ID breaking ties. Dashboard quality averages are weighted by litres. Centre dates use Asia/Kolkata.

Both roles can search the entire collection log and open a farmer’s history including payments and adjustments. The operator Payments page lists their own payments today. Detailed reports, posting adjustments, the centre ledger and farmer updates remain admin-only.

The top bar checks internet access and centre connectivity separately. While a signed-in tab is visible, DairyFlow checks the centre's health and makes a credential-free HTTPS HEAD request to `https://www.gstatic.com/generate_204` every 10 seconds and on network or focus changes. The request excludes referrers and business data. A blocked probe can show the internet as unavailable while local operations still work. To use your own independent HTTPS endpoint, set `VITE_INTERNET_PROBE_URL` before building. Allow this endpoint in your deployment's connect-src policy.

V15 adds a reset boundary to centre settings, defaulting to zero. The migration alone clears nothing. After an explicit whole-centre reset that preserves auto-increment IDs, the browser removes queued deliveries for the signed-in account through the retired farmer ID before replaying. Never reuse internal farmer IDs after a reset. Keep separate browser profiles for separate centres.

Each registered milk type counts once per farmer, date and shift. V14 adds an optional address, a history of registered milk types and an index for dated farmer queries. See [the daily workflow](docs/first-collection.md) for examples.

Sign in online and allow the workspace to load before working offline. IndexedDB commits each delivery to the account’s queue before attempting a POST. Replays keep the original request key, chart and collection time. Keep the browser data intact. Use the same browser profile and account after reconnecting. While open and signed in, the app retries transient failures on reconnect, on returning to the tab and periodically while visible. Use **Offline queue → Synchronize** to retry immediately and **Review** for entries rejected by the server. Payments require connectivity.

Separate deliveries in the same shift are permitted. Retries use the original request UUID. The transaction locks the farmer row, calculates the new balance and writes the credit, receipt and notification job together. Date-filtered reports show intake by collection date. The displayed balance on a receipt is the ledger balance when the collection was posted.

Saving a collection creates a printable receipt and automatically queues an eligible SMS to the farmer's registered number. The two-column SMS uses the saved centre name, shift, collection time, milk type, litres, FAT, SNF, approved rate, earnings and updated balance. Both roles use the administrator’s saved profile name for the sign-off. Follow the [Android SIM setup guide](docs/android-sms.md) to connect SMSGate Cloud Server or Local Server. Live SMS requires owner approval, centre dispatch enabled and farmer receipt consent. Staff mobile numbers are contact details. The demo simulates eligible receipts.

## Print cash payment receipts

1. Sync pending collections first. As an administrator or operator, open **Payments → Payment receipts** or **Farmers → Payment receipts**. For one farmer, **Farmers → View → Payment receipt** preselects that profile and its preferred language.
2. Choose a farmer or **All farmers**, English, Marathi or Kannada, and both dates. The range includes the start and end dates. All farmers includes inactive profiles and accounts with no deliveries in the period. It uses the full directory, independent of the current search or page.
3. Select **Preview receipts**. Use the arrows to inspect individual pages. **Refresh** reloads saved transactions. If the ledger changes while you prepare a batch, refresh before handing out cash.
4. Choose **Print** for one print job or **Download PDF** for a single file. Use A4 landscape and single-sided printing to keep farmers on separate sheets. Each new farmer starts on a fresh page. Long periods repeat the farmer details and show the settlement once on the final page.
5. Check the amount before paying. Use **Record payment** once when you actually pay the farmer. Printing, downloading and reprinting never post a payment or send an SMS.

The account number is the farmer ID. The receipt lists every date, including days without deliveries. Multiple deliveries in a shift are combined. The FAT, SNF and price are weighted by litres. Earnings use the original saved amounts. Net payable is the opening balance plus gross earnings and other credits, less posted payments (including amounts already advanced) and deductions. A negative result is shown as an advance carried forward with zero payable. In-period reversals cancel their originals. Corrections to older entries affect the current period. The amount reflects the selected end date, so a later payment will appear only when the end date includes it.

## Verification and project layout

- `frontend/` contains the React UI, offline queue, rate editor, spreadsheet export and browser tests.
- `backend/` is the Spring Boot backend. It includes the Maven wrapper, Flyway, HTTP tests and a [Postman collection](backend/postman/AuthApp.postman_collection.json).
- `docs/` contains operator guidance, test evidence and the [release review](docs/release-review.md).
- `Start-DairyFlow.ps1` starts the managed local centre. `.local/` is private runtime state, excluded from Git.
- `compose.yaml` is an optional separate local stack with its own named volume. Supply `DAIRY_DB_PASSWORD`, `DAIRY_ROOT_PASSWORD`, and the two initial admin variables, then use `docker compose up --build` with ports available. Keep the same volume and database password for subsequent runs.

Run `mvn.cmd -f backend/pom.xml test` and `node --test frontend/tests/*.test.mjs`. Browser tests **create and change data**. Use a fresh disposable centre with `DAIRY_PROFILES=dev,demo` and `DAIRY_SEED_DEMO=true` in the isolated Compose environment. Set `DAIRY_TEST_URL`, `DAIRY_TEST_EMAIL`, `DAIRY_TEST_PASSWORD` and optionally `CHROME_PATH`. Follow the order in [.github/workflows/verify.yml](.github/workflows/verify.yml). The runner uses Playwright Core and an installed Chrome browser. Do not run the browser suite on client data.

### Repeat the MySQL restart check

1. Use a separate empty test schema with no fixtures. Start `.\backend\Start-WithMySql.ps1 -FirstAdmin -SimulateSms` and the frontend as described above.
2. In a separate terminal, provide the test site URL and test administrator credentials through the three `DAIRY_TEST_*` variables above for this session only. Run `node frontend/tests/mysql-persistence.mjs save` from the project root. This creates synthetic financial records and checks simulated delivery.
3. Stop the test API with Ctrl+C. Run `.\backend\Start-WithMySql.ps1 -SimulateSms` against the same schema. Run `node frontend/tests/mysql-persistence.mjs verify` in the test terminal. A new browser session checks the saved data and confirms that the receipt still has exactly one attempt. Close the test terminal when done.
