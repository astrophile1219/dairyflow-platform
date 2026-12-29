# DairyFlow staff authentication

The API uses email and password with a server-side session. An initial administrator is provisioned from environment variables. An authenticated administrator can create operators. The API assigns OPERATOR when creating an account.

## Run locally

See the [Windows and custom MySQL instructions](../README.md). The Windows launcher provisions its own private database automatically. For your own MySQL service use Java 25, create a dedicated empty database and grant the configured user permission to apply migrations and use that schema. From the project root, build with `mvn.cmd -f backend/pom.xml package` and run `.\backend\Start-WithMySql.ps1 -FirstAdmin` to enter the values privately. Omit the switch on later starts. Alternatively supply backend process variables directly.

| Variable | Value |
|---|---|
| SPRING_PROFILES_ACTIVE | dev for local HTTP on loopback |
| DB_URL | JDBC connection URL, for example `jdbc:mysql://127.0.0.1:3306/dairyflow_db?connectionTimeZone=UTC` |
| DB_USERNAME | Dedicated MySQL user |
| DB_PASSWORD | That user's database password |
| ADMIN_EMAIL | Initial administrator's email |
| ADMIN_PASSWORD | Initial administrator's password, minimum 12 characters and at most 72 UTF-8 bytes |

With backend process variables set, run `./mvnw spring-boot:run` or `.\mvnw.cmd spring-boot:run` on Windows from `backend/`. The base URL is `http://127.0.0.1:8888/api/v1`. The application validates the schema after Flyway migrations. After the first successful bootstrap, remove both bootstrap variables from the run configuration. Supplying the same administrator email leaves the stored password as-is. A different email cannot create another administrator through bootstrap.

For a pre-existing Hibernate-managed database, back it up and verify the three auth tables against [the initial migration](src/main/resources/db/migration/V1__staff_accounts.sql). Once confirmed compatible, explicitly baseline that database at migration version 1 with Flyway and then start the app to seed roles with version 2. Automatic baselining is disabled. Never baseline a database with missing or mismatched tables. Existing staff must have BCrypt hashes, enabled accounts and an ADMIN or OPERATOR role assignment. Prefixes such as ROLE_ADMIN are accepted for existing assignments.

## Change a password

From the sidebar, select **Change password**. The protected `POST /auth/password` endpoint accepts `currentPassword` and `newPassword` with the session cookie and a fresh CSRF header. It checks the old password before changing the stored BCrypt hash. Success returns 204 and ends the current session. The session registry expires other sessions for this account on the same server. Sign in again on each device.

## Test with Postman

1. Start the app on a dedicated local test database.
2. Import [AuthApp.postman_collection.json](postman/AuthApp.postman_collection.json) into Postman Desktop. Set local environment variables `adminEmail` and `adminPassword` to the administrator credentials. The collection defaults to `http://127.0.0.1:8888/api/v1`. Override `baseUrl` locally if you changed the port.
3. With an empty cookie jar for the local host, run the collection in order with cookies enabled. The collection obtains CSRF tokens and creates one synthetic operator per successful run.
4. Expect admin login 200, operator creation 201, operator access to provisioning 403, logout 204 and a subsequent identity request 401.

| Method and relative path | Behavior |
|---|---|
| GET /health or /status | Public availability response |
| GET /auth/csrf | Returns token and headerName for the current session |
| POST /auth/login | Validates credentials and optional mobile, rotates the session ID and returns a staff identity |
| GET /auth/me | Returns the signed-in staff profile and roles |
| PUT /auth/profile | Admin or operator changes their own name and mobile using an authenticated session and CSRF token |
| POST /admin/users | Admin creates an operator with email, name, password, mobile and optional image. Older API clients may omit mobile. |
| POST /auth/logout | Invalidates the session and clears the cookie |

For manual requests, retain the `AUTHAPPSESSION` cookie. Supply the token from `GET /auth/csrf` in `X-CSRF-TOKEN` on POST requests, including login and logout. Fetch a fresh token after login. Invalid credentials return a generic 401. Missing CSRF and insufficient permissions return 403 with distinct codes. Login requests are rate-limited per connection source.

Run `.\mvnw.cmd verify` on Windows, or `./mvnw verify` elsewhere, to execute the HTTP integration test. By default it uses an isolated H2 database. Set `AUTHAPP_TEST_DB_URL`, `AUTHAPP_TEST_DB_USER` and `AUTHAPP_TEST_DB_PASSWORD` for a **fresh disposable MySQL database** to exercise the real migrations. The test provisions and modifies synthetic accounts in that database.

The base configuration expects HTTPS for the session cookie. Use the `dev` profile for loopback HTTP. Sessions expire after 30 minutes of inactivity and are held by the running application instance.

## Automatic SMS receipts

Use [SMSGate Local Server on an Android phone](../docs/android-sms.md). For backend-only deployments, inject these values into the API process through a private secret mechanism. The Windows launcher handles this for the local centre.

| Setting | Value |
| --- | --- |
| `DAIRY_ANDROID_SMS_ENABLED` | Defaults to false. Enable only with owner approval. |
| `DAIRY_ANDROID_SMS_URL` | Private IPv4 base address with scheme and port, without a trailing slash. |
| `DAIRY_ANDROID_SMS_USER`, `DAIRY_ANDROID_SMS_PASSWORD` | Local Server credentials from the device. |
| `DAIRY_ANDROID_SMS_SIM` | One-based SMSGate SIM number, 1–3. |

V19 stores the selected SIM on the receipt job. Existing notices with no Android SIM are excluded from the Android worker. The job, recipient and receipt text commit with the collection. The worker claims eligible jobs for its SIM every five seconds and rechecks consent, mobile, account, centre settings and reversals. It sends the collection request key as the message ID over authenticated `POST /message` after releasing the transaction. Connection failures back off. Ambiguous submissions require reconciliation in SMSGate. The demo never submits to the device. The authenticated staff mobile remains a profile field and has no influence on SIM routing.

Before posting, the worker checks `GET /message/{requestKey}` on the device. Only a 404 permits a POST. A 401 or 403 is a failed login. The protected DairyFlow endpoint `POST /dairy/notifications/{id}/check` reconciles an Unknown job on the configured SIM using only a GET on the phone. Operators are limited to today's receipts. The lookup does not increment attempts or submit SMS. The setup script verifies the protected device route because health alone can be public.

Run `LiveSmsWorkerTest` against a disposable migrated MySQL centre with no live jobs using `DAIRY_SMS_TEST_DB_URL`, `DAIRY_SMS_TEST_USER` and `DAIRY_SMS_TEST_PASSWORD`. It rolls back synthetic records and mocks the gateway.

The collection form records volume in litres. Nullable `weight_kg` from V18 and the optional `weightKg` API field remain for old clients and pending offline requests. The receipt excludes weight and the internal ID. It snapshots the saved centre and first enabled administrator’s profile name with the collection data on save. V20 uses a unique generated column to release mobile numbers on deletion and retain the original profile and ledger.

## Legacy direct-message API (separate from Android receipts)

The client no longer offers a manual message dialog. Existing API integrations can still read `GET /dairy/farmers/{id}/messages` to verify the contact and see which direct channels are enabled. These endpoints are separate from automatic collection receipts. The demo profile simulates submission and ignores live credentials.

V16 creates a separate direct-send register. The protected `POST /dairy/farmers/{id}/messages` accepts a UUID `key`, `channel` (SMS or WhatsApp), `expectedMobile` (the saved 10-digit number), `body` (1–640 characters) and `consent` (true). The server locks the farmer to verify the number and reserve the key, then releases the transaction before calling the provider. It stores a request fingerprint, farmer ID, actor, timestamp, channel, outcome and provider reference without retaining the message text. Replaying the same request returns the recorded outcome. Check Pending and Unknown requests against provider records before resending. A provider acceptance is not a delivery confirmation.

### Optional direct sending

Activate only after owner approval. Supply the following settings to Spring Boot through a server-side secret store or environment, never through Vite. Restart the API after a change. Omit the sender for any channel that should keep opening the device app.

| Setting | Purpose |
| --- | --- |
| `DAIRY_TWILIO_ENABLED` | Explicitly set to `true` to enable configured senders. Defaults to off. |
| `DAIRY_TWILIO_ACCOUNT_SID` | Twilio account SID starting with AC |
| `DAIRY_TWILIO_API_KEY` and `DAIRY_TWILIO_API_SECRET` | API key SID starting with SK and its secret |
| `DAIRY_TWILIO_SMS_FROM` | SMS-enabled sender number with country code and leading + |
| `DAIRY_TWILIO_WHATSAPP_FROM` | Approved WhatsApp sender number with country code and leading +, without the channel prefix |

The [Twilio Messages API](https://www.twilio.com/docs/messaging/api/message-resource) receives a free-form message and the Indian recipient number with +91 added. For [WhatsApp Business](https://www.twilio.com/docs/whatsapp/api), free-form sending is limited to the 24-hour customer-service window. This composer does not send approved templates outside that window. Confirm sender registration, supported destinations, consent, spending limits and actual delivery on an authorized test handset before enabling direct use. The existing receipt worker remains separate.

## Collection and farmer history

- `GET /dairy/farmers/{id}/statement` returns the selected profile, journal entries and totals from one read-only snapshot for either staff role. Optional `from` and `to` parameters accept inclusive ISO calendar dates in centre time. Omitting both returns all recorded history. Unknown and deleted farmers return 404. Invalid ranges return 400. The response omits operator emails and idempotency keys. The browser builds Excel and PDF files from this result.

Authenticated administrators and operators can call these read-only endpoints under `/api/v1`.

- `GET /dairy/collections` accepts optional `farmer` (internal numeric key), `search` (public farmer ID, current or recorded name, receipt), `from` and `to` (inclusive ISO dates), `milk` (Cow, Buffalo, Both), `shift` (Morning or Evening), `sort` (Newest, Oldest, Farmer, Quantity, Amount) and `page` (one-based). Pages contain up to 20 deliveries. Counts include reversed entries. Totals exclude them and cover all matching pages.
- `GET /dairy/farmers/{id}/history` uses the internal farmer key. It returns daily aggregates by type and shift, monthly movements, payment and adjustment entries, and recorded eligibility periods. Removed profiles are unavailable. Administrator-only journal changes still use the existing protected routes.

Farmer registration and update accept an optional single-line `address` up to 250 characters. V14 retains the existing village field. Date boundaries use the centre's calendar.
