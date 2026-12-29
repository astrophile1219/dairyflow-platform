# DairyFlow deployment for one collection centre

For Oracle Cloud, start with [Oracle Free Tier, encrypted backups and SMSGate Cloud](oracle.md). For a Maharashtra centre, see [hosting choices, shift checks and outage recovery](maharashtra.md). Steps 2–5 below target DigitalOcean. Use your selected provider's actual database port, private DNS name, CA, privileges and backup procedure.

## Fix before hosting

| Priority | Finding | Required action |
|---|---|---|
| Block launch | [Compose](../../compose.yaml), the Windows launchers and the example development configuration are for local use. The development profile relaxes the secure cookie setting. Local MySQL options disable TLS. | Build the two artifacts below. Run only `prod`, use HTTPS, verify the MySQL host and CA, leave all demo options off and bind Java to loopback. Never publish the Windows setup or a copy of the workspace. |
| Block launch | The [React client](../../frontend/src/services/api.js) uses relative `/api/v1` requests, same-origin cookies and a CSRF token. Spring uses an in-memory login session. | Serve one origin, preserve the complete API path and keep one API instance. Trust forwarded headers only from the local proxy. Test real client IP handling for login throttling. Users sign in again after a restart. |
| Block launch | Local tests used MySQL 8.0.44. [New managed clusters use MySQL 8.4](https://docs.digitalocean.com/products/databases/mysql/details/limits/). The [23 migrations](../../backend/src/main/resources/db/migration) and the application need a rehearsal there. | Test fresh install, upgrade from the intended source if relevant, TLS, restart and restore in isolated staging. Check V22 farmer codes for collisions if upgrading an older schema. No Flyway clean, baseline shortcuts or edits to released SQL. |
| Block live receipts | [AndroidSmsGateway](../../backend/src/main/java/com/dipak/authapp/dairy/AndroidSmsGateway.java) supports SMSGate Cloud or a private Local Server. The hosted machine needs a verified route. | Test the chosen route, reconcile the existing queue, verify recipient consent and confirm owner/carrier approval before enabling live delivery. |
| Block handover | [/health](../../backend/src/main/java/com/dipak/authapp/controllers/HealthController.java) checks MySQL and responds with HTTP 503 during a database failure. The admin workspace reads extensive history. | Enable the monitoring timer and add an authenticated read test. Benchmark real shift load and bulk reports with synthetic data of comparable size. If slow, paginate history on the server before expanding capacity. |
| Block transfer | Unsent collections live in the original browser. A new domain cannot read that queue. | Drain each device and each staff account before switching origins. Keep the old centre offline after the final dump. Never let two centres independently accept writes. |

## Recommended setup and budget

Use a client-owned DigitalOcean account with MFA. Choose [Bengaluru if available](https://docs.digitalocean.com/products/databases/mysql/details/availability/) for both the Ubuntu 24.04 LTS Droplet and managed MySQL in one VPC. Browser → HTTPS Caddy → static React files or Spring Boot on loopback → private MySQL. The phone connects outbound through WireGuard. Build off the server.

| Option | Estimated USD/month | Operating trade-off |
|---|---:|---|
| One 2 GiB [Droplet](https://www.digitalocean.com/pricing/droplets) for both apps plus [managed MySQL](https://www.digitalocean.com/pricing/managed-databases) 1 GiB single node | $12 + $15.15 = **$27.15** | Simplest for a small centre that can tolerate recovery time. One app host and one DB node can each cause downtime. |
| Same arrangement with 4 GiB app host | $24 + $15.15 = **$39.15** | More space for reports and peak load. Reassess JVM heap after measuring. |
| [Separate static hosting](https://docs.digitalocean.com/products/app-platform/details/pricing/) plus the same API and DB | From **$27.15** within free static allowances | Independent releases. Requires an edge proxy preserving `/api/*` on one origin or changes to fetch credentials, CORS, CSRF, cookie policy and offline tests. |
| 2 GiB app host plus 2 GiB primary and matching standby | About **$72.90** where available | Prefer this for a paying client who requires DB failover. Verify [standby eligibility and plan restrictions](https://docs.digitalocean.com/products/databases/mysql/details/pricing/) at checkout. The app host remains a single point of failure. |

Agree downtime and recovery targets with the owner before choosing the budget tier. Estimates exclude taxes, domain, external backup storage, extra traffic, temporary restore clusters and carrier charges. If continuous app availability is required, first externalize sessions and rate limits and test concurrent workers, then put two app hosts behind a trusted load balancer.

## 1. Prepare a versioned release

Run this in a clean Linux build job at the project root with current patched JDK 25, Maven, Node 24 and npm. Check [CI](../../.github/workflows/verify.yml) and the [test instructions](../../README.md). Run the browser suite only against disposable data. Fail the release on failed tests, unreviewed dependency findings, secrets or missing assets. Give each release a unique ID, for example a verified commit SHA. Confirm the project files are actually tracked if Git is rooted above this directory.

```bash
set -euo pipefail
java -version
mvn -version
node --version
npm --prefix frontend ci
node --test frontend/tests/*.test.mjs
npm --prefix frontend run build
mvn -f backend/pom.xml clean package
REL=$(git rev-parse --short=12 HEAD)
mkdir -p "out/$REL/ui"
cp -a frontend/dist/. "out/$REL/ui/"
cp backend/target/authapp-0.0.1-SNAPSHOT.jar "out/$REL/app.jar"
cp -a docs/deployment "out/$REL/ops"
tar -czf "$REL.tgz" -C out "$REL"
sha256sum "$REL.tgz" > "$REL.tgz.sha256"
scp "$REL.tgz" "$REL.tgz.sha256" deploy@SERVER_IP:
```

Use a protected artifact store or verify the hash independently from trusted CI. Never transfer `.local`, `.env`, database directories, dumps inside the artifact, Windows credential XML, test logs or keys. Keep backend secrets out of `VITE_*`, browser bundles, Git and shell arguments. Rotate anything previously disclosed.

## 2. Provision the host and network

1. Create the host with SSH keys and a sudo account named `deploy`. Use a cloud firewall. Permit TCP 22 from the administrator's IP only, TCP 80/443 for the site and UDP 51820 for WireGuard when required. Keep 8888, 5173, 8080 and database ports closed to the public. Do not put a CDN in front of this proxy configuration.
2. Set the DNS A record for the client hostname to the host. Set AAAA only if IPv6 works. Restrict 443 to testers during acceptance when possible. Keep the old centre serving until the agreed freeze. Use a separate hostname, database and isolated SMS route for staging.
3. On the new dedicated host install [Caddy's stable package](https://caddyserver.com/docs/install) and [Temurin 25](https://adoptium.net/installation/linux/) from their signed Ubuntu repositories. After registering those repositories, run the following as `deploy`. Replace `RELEASE_ID` with the ID above.

```bash
set -euo pipefail
sudo apt-get update
sudo apt-get install -y caddy temurin-25-jdk mysql-client wireguard curl
sudo systemctl stop caddy
/usr/bin/java -version
sudo useradd --system --user-group --home-dir /srv/dairyflow --shell /usr/sbin/nologin dairyflow
sudo install -d -m 755 /srv/dairyflow/releases
sudo install -d -m 750 -o root -g dairyflow /etc/dairyflow
REL=RELEASE_ID
sha256sum -c "$REL.tgz.sha256"
sudo tar --no-same-owner -xzf "$REL.tgz" -C /srv/dairyflow/releases
DIR=/srv/dairyflow/releases/$REL
sudo chmod 755 "$DIR"
sudo chmod -R a+rX "$DIR/ui"
sudo chown root:dairyflow "$DIR/app.jar"
sudo chmod 640 "$DIR/app.jar"
sudo ln -s "$DIR" /srv/dairyflow/current
OPS=/srv/dairyflow/current/ops
sudo install -m 644 "$OPS/dairyflow.service" /etc/systemd/system/dairyflow.service
sudo systemctl daemon-reload
```

Confirm Java reports version 25. The service has a 768 MiB heap ceiling. Keep Ubuntu security updates enabled, check time synchronization and schedule reboots outside milk collection hours. On repeat releases reuse the account, stage a new directory and follow step 8.

## 3. Prepare managed MySQL

Create the cluster in the same VPC. Under Trusted Sources allow only the app host and explicitly approved restore hosts. From [Connection Details](https://docs.digitalocean.com/products/databases/mysql/how-to/connect/) copy the **private DNS hostname**, port, and download the CA to the host as `$HOME/ca-certificate.crt`. Check the certificate against the provider copy before trusting it. The example uses port 25060.

```bash
DBHOST=PRIVATE_DB_HOST
DBPORT=25060
sudo install -m 644 "$HOME/ca-certificate.crt" /etc/dairyflow/ca.crt
sudo keytool -importcert -alias managed-mysql -file /etc/dairyflow/ca.crt \
  -keystore /etc/dairyflow/mysql-ca.p12 -storetype PKCS12 -storepass changeit
sudo chmod 644 /etc/dairyflow/mysql-ca.p12
DBARGS=(--host="$DBHOST" --port="$DBPORT" --ssl-mode=VERIFY_IDENTITY --ssl-ca=/etc/dairyflow/ca.crt)
mysql "${DBARGS[@]}" -u doadmin -p defaultdb
```

The truststore contains only a public CA. The literal `changeit` is for that file only. Use unique random secrets for every login. If the private DNS name fails [Connector/J identity checks](https://dev.mysql.com/doc/connector-j/en/connector-j-server-authentication.html), resolve the certificate or hostname issue with the provider. Keep verification enabled.

Create fresh users `df_app` and `df_migrate` in the cluster's Users & Databases panel. Check [existing privileges](https://docs.digitalocean.com/products/databases/mysql/how-to/modify-user-privileges/). Run these statements only against a new target with those new accounts. Remove any broader pre-existing grants on those accounts and recheck. Stop if the schema already exists.

```sql
CREATE DATABASE dairyflow CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
GRANT SELECT, INSERT, UPDATE, DELETE ON dairyflow.* TO 'df_app'@'%';
GRANT ALL ON dairyflow.* TO 'df_migrate'@'%';
SHOW GRANTS FOR 'df_app'@'%';
SHOW GRANTS FOR 'df_migrate'@'%';
SHOW SESSION STATUS LIKE 'Ssl_cipher';
exit
```

Use the runtime user only for the application. Keep migration privileges out of normal operation. Check that five pooled connections plus administration and backups fit the cluster limit. Reuse `DBARGS`, `OPS` and `DIR` in the same Bash session below.

## 4. Choose one data path before starting Java

**Fresh client.** Leave `dairyflow` empty. The first boot in step 5 creates the schema and first administrator. Configure centre name, administrator profile, staff, rates, consent and dispatch deliberately. Keep all practice data in staging.

**Existing client.** Obtain explicit transfer approval. Identify the exact source server, port and schema from the running backend's startup destination. Several local databases may exist. Confirm ownership and that the database contains only this client's records. Test the upgrade on a copy first. If a previous version has sample records mixed with real accounts, stop and agree a separate migration plan.

1. Have all users sync the offline queue on the old URL. Resolve conflicts, inspect the SMS outbox and record outstanding requests. Pause collections, payments and changes. Stop the old app and all its workers, keeping MySQL running. Preserve the old database untouched. Run [reconcile.sql](reconcile.sql) against V22 through V24 privately and save the results securely. For older versions compare pre-upgrade ledger totals and test V22 code transformations first.
2. Run the following with a compatible MySQL client on a protected source machine. Replace each placeholder with the verified source. On Windows use `mysqldump.exe` with `--result-file` in a restricted directory to avoid PowerShell encoding changes. Include the full database with Flyway history, identity, accounts, journal, rate snapshots, receipt queue and audit. The current schema has no stored routines or events.

```bash
umask 077
mysqldump -h SOURCE_HOST -P SOURCE_PORT -u SOURCE_READER -p \
  --single-transaction --quick --hex-blob --no-tablespaces \
  --set-gtid-purged=OFF --skip-add-drop-table --skip-add-locks \
  --result-file=centre.sql SOURCE_SCHEMA
sha256sum centre.sql > centre.sql.sha256
scp centre.sql centre.sql.sha256 deploy@SERVER_IP:
```

3. Protect the dump as sensitive client data. Use encrypted disks, SSH and a private destination directory. In the host session confirm that the destination has **zero tables** before importing. Use a new empty destination for each retry.

```bash
chmod 600 centre.sql centre.sql.sha256
sha256sum -c centre.sql.sha256
mysql "${DBARGS[@]}" -u df_migrate -p dairyflow -e 'SHOW TABLES'
# Continue only after confirming the correct, empty destination.
mysql "${DBARGS[@]}" -u df_migrate -p dairyflow < centre.sql
```

Keep SMS disabled until every outstanding job has been reconciled with the original phone. An old queued job with the same SIM slot can be picked up on the hosted instance. Do not leave plaintext exports on either host after the agreed retention window. Keep an independently encrypted backup.

## 5. Start privately, migrate once and remove elevated access

On the host install the [runtime settings](runtime.env.example) and [temporary migration settings](migration.env.example). These commands initialize new files only. For future releases retain the existing runtime file. Edit secrets on the host with a private editor, avoiding shell history, Git, frontend files, screenshots and editor backups. Root owns both files with mode 0600. Systemd reads them before switching users. Restrict host access since privileged users can inspect process environments.

```bash
sudo install -m 600 "$OPS/runtime.env.example" /etc/dairyflow/runtime.env
sudo install -m 600 "$OPS/migration.env.example" /etc/dairyflow/migration.env
sudoedit /etc/dairyflow/runtime.env /etc/dairyflow/migration.env
```

- In `/etc/dairyflow/runtime.env` replace `PRIVATE_DB_HOST`, port and schema in `DB_URL` and enter `DB_USERNAME` and `DB_PASSWORD` for `df_app`. Keep the extra JDBC options. Use single-quoted systemd values for secrets without embedded single quotes. Keep `DAIRY_ANDROID_SMS_ENABLED=false`.
- In `/etc/dairyflow/migration.env` set the credentials for `df_migrate`. **Fresh database only**, uncomment `ADMIN_EMAIL` and `ADMIN_PASSWORD` and set the owner's email and a unique password from the owner's password manager, e.g. 24 random ASCII characters. The backend accepts 12–72 characters and at most 72 UTF-8 bytes. On imported databases with an admin leave both unset. Bootstrap never resets an existing password.
- The temporary file overrides runtime settings. Only this maintenance start runs Flyway. All future releases with SQL changes must repeat this controlled step with a current backup and no bootstrap values. Do not expose traffic while elevated.

```bash
sudo systemctl start dairyflow
sudo journalctl -u dairyflow -n 60 --no-pager
curl --retry 30 --retry-connrefused --retry-delay 2 -fsS http://127.0.0.1:8888/api/v1/health
mysql "${DBARGS[@]}" -u df_app -p dairyflow < "$OPS/reconcile.sql"
```

Require 24 successful versions through V24 for this build, zero failed migrations, zero ledger balance mismatches and no missing collection notices. Compare the source and target totals, farmer balances, consent, price counts, settings and receipt statuses. Inspect imported administrator access. Stop on any discrepancy. A successful health response alone is insufficient.

```bash
sudo systemctl stop dairyflow
sudo unlink /etc/dairyflow/migration.env
sudo systemctl enable --now dairyflow
curl --retry 30 --retry-connrefused --retry-delay 2 -fsS http://127.0.0.1:8888/api/v1/health
sudo journalctl -u dairyflow -n 30 --no-pager
```

Rotate or lock the migrator between releases. Verify the backend started with `prod`, restricted credentials, expected MySQL destination and no bootstrap secret. Hibernate still validates mappings. If connection or migration fails, stop the service, inspect SQL state, grants, TLS and Flyway history. Preserve evidence before recovery.

## 6. Serve HTTPS and verify the browser

On a new dedicated server install the [proxy template](Caddyfile). Replace `milk.example.com` with the real DNS hostname. Keep only the UI directory web-accessible.

```bash
sudo install -m 644 "$OPS/Caddyfile" /etc/caddy/Caddyfile
sudoedit /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
SITE=https://milk.example.com
curl -fsSI "$SITE/"
curl -fsS "$SITE/api/v1/health"
curl -fsS -o /dev/null "$SITE/api/v1/auth/csrf"
```

[Caddy obtains and renews certificates](https://caddyserver.com/docs/automatic-https) with working DNS and ACME connectivity. Verify the public certificate, HTTP redirect, API JSON responses and access restrictions. Confirm `AUTHAPPSESSION` has Secure, HttpOnly and SameSite=Lax in the browser, CSRF protection is active and sign-out invalidates access. Verify both staff roles and session expiry. Run a private authenticated workspace check. Keep application logging free of tokens, receipt bodies and phone numbers. Test a previously installed browser after updates since [the service worker](../../frontend/public/sw.js) caches the shell. Bump the cache version on shell changes, retain older hashed assets during transition and never clear a device that has pending entries.

## 7. Connect SMSGate privately

The current release already supports SMSGate Local Server. Prefer a dedicated Android phone on power with SMS permission, correct SIM, unrestricted background operation, screen lock and gateway start after reboot. Confirm the client can use the SIM for automated business messages with their carrier and review [TRAI guidance](https://www.trai.gov.in/advice-to-senders) before launch. Consent and a successful individual test do not establish permission for bulk business traffic.

1. Choose an unused private subnet. Use the WireGuard Android app to create a tunnel, generate phone keys there and exchange **public keys only**. On the server generate the server pair once as root in `/etc/wireguard` using [WireGuard's instructions](https://www.wireguard.com/quickstart/). Keep the private file and `wg0.conf` at mode 0600.
2. Configure `/etc/wireguard/wg0.conf` as follows, replacing placeholders locally. Never include keys in the project.

```ini
[Interface]
Address = 10.77.0.1/24
ListenPort = 51820
PrivateKey = SERVER_PRIVATE_KEY

[Peer]
PublicKey = PHONE_PUBLIC_KEY
AllowedIPs = 10.77.0.2/32
```

3. On Android set the interface address `10.77.0.2/32`. Add a peer with the server public key, endpoint `SERVER_PUBLIC_IP:51820`, allowed IPs `10.77.0.1/32` and persistent keepalive 25 seconds. Enable the tunnel and SMSGate Local Server. Restrict access to trusted peers, block all unnecessary inbound access from the phone to the host and avoid port forwarding the gateway. No internet routing through the phone is required.
4. On the host run the checks below. The second command prompts for the gateway password. Check the returned device and SIM privately. A 200 from public health alone does not verify credentials.

```bash
sudo systemctl enable --now wg-quick@wg0
sudo wg show wg0 latest-handshakes
curl --noproxy '*' --max-time 8 -fsS http://10.77.0.2:8080/health
curl --noproxy '*' --max-time 8 -fsS --user GATEWAY_USERNAME http://10.77.0.2:8080/device
```

5. Confirm SMSGate listens on this phone's tunnel interface. If it only listens on Wi-Fi, use a trusted centre router as the WireGuard peer with a restricted route to the phone's reserved private LAN IP and port, or use Cloud mode below. Keep Basic authentication traffic inside the encrypted route. Never publish port 8080.
6. With owner approval and the old worker stopped, review all Queued, Retrying, Sending and Unknown jobs. Enable `DAIRY_ANDROID_SMS_ENABLED=true` in `/etc/dairyflow/runtime.env`, uncomment `DAIRY_ANDROID_SMS_URL`, `DAIRY_ANDROID_SMS_USER`, `DAIRY_ANDROID_SMS_PASSWORD` and `DAIRY_ANDROID_SMS_SIM`. Use the verified URL, login and SIM. Run `sudo systemctl restart dairyflow`. Check Settings → receipt dispatch, centre name, administrator profile and Farmers → Edit → receipt consent for each consenting farmer. Check the registered ten-digit number.
7. For hosted acceptance obtain separate approval for a single end-to-end receipt on an isolated acceptance centre with the same route. Use a new collection for the approved recipient. Confirm one journal credit, one notice, the phone outbox and actual handset receipt. Compare amount and balance. The earlier local test used the one authorization already given. Never generate a fictitious payment in the live ledger.

### Outages and recovery

| Event | Expected result and operator action |
|---|---|
| Database commit succeeds | The journal event and [notice](../../backend/src/main/java/com/dipak/authapp/dairy/SmsReceipts.java) commit together. Sending happens later, outside the farmer lock. Never re-enter milk to repair a receipt. |
| Gateway configured but unreachable before submission | The [worker](../../backend/src/main/java/com/dipak/authapp/dairy/LiveSmsWorker.java) checks roughly every five seconds, revalidates eligibility and retries with increasing delays from 10 seconds to 15 minutes. Eligible failures remain available across restarts. |
| Accepted | The phone accepted the request. Confirm carrier delivery separately. A phone without signal may still accept work. |
| Ambiguous send or crashed worker | Unknown, including expired five-minute Sending claims. Use the receipt status check against the same phone and inspect its history before any resend. The gateway looks up the original request ID before posting. |
| Login rejected or gateway rejected | Failed. Correct credentials, SIM or permissions and reconcile with the phone. |
| No consent, disabled dispatch, unusable number or no configured provider at save | Suppressed. Enabling later does not replay those notices. A restored worker can still process older eligible queued jobs. |
| Browser loses connection | An offline collection remains in that browser until server synchronization. Reopen the original site with the same account and database identity and verify the queue drains. No SMS until commit. Keep payments online. |

### Cloud mode

Use [the Cloud Server setup](oracle.md#6-smsgate-cloud-server) and the [backup and monitoring timers](oracle.md#5-automatic-backups-and-monitoring). A Cloud setup does not use WireGuard. For DigitalOcean set the actual port (usually 25060) and use the cluster dashboard to provision a backup login with the stated grants.

## 8. Backups, monitoring and rollback

**Backups.** Verify [automatic daily backups and seven-day point-in-time recovery](https://docs.digitalocean.com/products/databases/mysql/how-to/restore-from-backups/) in the cluster dashboard. Retain the original cluster. Deleting it can destroy its recovery history. Maintain a second encrypted backup outside that account. Agree retention with the client. A practical policy is a nightly logical dump after the last shift, 30 daily copies and a pre-release copy. Use a dedicated read-only backup login with SELECT, SHOW VIEW and any required TRIGGER permissions, no schema-write access, a protected MySQL option file, encrypted off-host storage, separate recovery key custody and an alert if no verified archive arrives within 26 hours. Do not send a plaintext dump by email. Save access-controlled release hashes and recovery configuration separately.

**Restore drill before handover and monthly.**

1. Record a time with a known set of committed entries and save [the SQL checks](reconcile.sql) privately at a quiet point. On staging, make a further synthetic entry to prove the chosen boundary.
2. In DigitalOcean → Databases → cluster → Actions → Restore from backup select that time and create a **new isolated cluster**. Restrict trusted sources to a recovery host. Alternatively retrieve and decrypt an independent archive and use step 4 with a new empty target. Exercise both methods over time.
3. Use the restored host's own CA, private hostname and privileges. Verify the API startup destination. Keep outbound SMS blocked and the gateway disabled. Never connect a test browser with pending real entries. Compare SQL results including per-farmer balances, rates, payments, notices and zero orphaned collections against the matching snapshot. Check settings and log in with an existing account. Confirm the later entry is absent. Record elapsed recovery time, backup timestamp, differences and sign-off.
4. For real recovery freeze writes, reconcile all post-backup collections and payments against the surviving source, receipts and cashbook and resolve ambiguous SMS outcomes before switching. Preserve original request keys and immutable journal history. Get owner approval for any unresolved loss. Keep the previous cluster isolated until recovery is signed off.

**Monitor.** Configure external HTTPS probes for `/` and `/api/v1/health` every minute. Separately check MySQL privately with `SELECT 1` and a restricted authenticated workspace read. Alert the named operator after two failed probes, on any restart loop, 5xx spike, certificate expiry under 14 days, disk or database storage above 80%, sustained memory pressure, failed backup or a growing SMS queue. Review outbox failures and Unknown immediately, and pending entries older than ten minutes. Confirm queue depth on every desk at shift close. Redact client data in logs. Review MySQL connection pressure and API latency during busy shifts.

```bash
sudo systemctl status dairyflow caddy wg-quick@wg0
sudo journalctl -u dairyflow --since '30 minutes ago' --no-pager
sudo systemctl restart dairyflow
curl --retry 30 --retry-connrefused --retry-delay 2 -fsS "$SITE/api/v1/health"
```

The [service](dairyflow.service) starts on boot and retries failed starts every minute. Inspect repeated failures with the journal and correct the database or credentials. Have users sign in again. Never retry an uncertain payment until the journal is checked.

**Deploy a later release or roll back.** Take a tested backup. Record the current release path and configuration version. Pause writes, drain offline queues and reconcile the outbox. Stage the verified release as in step 2 and keep the previous UI and JAR together. Use the following switch with the intended release ID only after reviewing schema compatibility. For a new migration repeat step 5 with the temporary override and no first-admin settings before resuming traffic.

```bash
readlink -f /srv/dairyflow/current
TARGET=/srv/dairyflow/releases/VERIFIED_RELEASE_ID
test -f "$TARGET/app.jar"
test -f "$TARGET/ui/index.html"
sudo systemctl stop dairyflow
sudo ln -s "$TARGET" /srv/dairyflow/next
sudo mv -Tf /srv/dairyflow/next /srv/dairyflow/current
# If a migration is needed, execute the maintenance start in step 5 first.
sudo systemctl start dairyflow
```

If schema compatible, repeat the switch with the previous ID, restore compatible settings, validate and reload Caddy if changed and retest both roles. MySQL DDL can partially commit. For incompatible schema changes keep writes closed and prefer a reviewed forward migration. Use the isolated restore process for data recovery. Never run Flyway clean, blindly repair history or overwrite newer transactions. Reconcile queued and accepted SMS before reactivation.

## 9. Owner acceptance checklist

- [ ] Private build, version, dependency review, DNS, HTTPS, restricted ports, database certificate, host recovery access and alerts verified.
- [ ] Staging on the target MySQL version. Run [the persistence test](../../frontend/tests/mysql-persistence.mjs) with `save` then `verify` across a restart on a **fresh disposable** centre with simulated SMS and no seeded fixtures as in the root README. Repeat real-profile sign-in, admin and operator permission checks, offline reconnect, duplicate prevention, shift totals and PDF/Excel reports on the protected staging origin.
- [ ] Verify local restart and full staging host reboot with no duplicate events. Complete the backup restore drill, compare signed payments and balances, and record recovery time. Test rollback on staging.
- [ ] Confirm gateway route after phone restart and network changes. Verify one separately approved staged receipt and no duplicate after restart. Review any migrated live notices before production enablement.
- [ ] Give the client ownership of domain, hosting, billing, credential vault, recovery codes, backup keys, SIM and escalation contacts. Record support hours, downtime tolerance, recovery targets and handover acceptance. Confirm deployment and provider activation explicitly.

See [observed verification and remaining checks](../evidence/README.md). The files here are deployment templates. They have not provisioned a server or changed a running centre.
