# DairyFlow on Oracle Cloud Free Tier

Use this for one Maharashtra collection centre. Start with a disposable staging database and synthetic data. The templates ship with SMS disabled. Keep the client on their existing installation until staging, backups, phone approval and cutover are complete. Do not run both systems as independent ledgers.

## 1. Create the account

1. Start at [Oracle Cloud Free Tier](https://www.oracle.com/cloud/free/) with the client's authorized business email. Verify the email, choose a tenancy name and use a unique password in the client's password manager. Enter the actual address and verification details directly on Oracle's site. Most registrations require a phone and a payment card for verification. Never send passwords, card numbers, login codes or private keys in chat.
2. Select India West (Mumbai) as home region if available. Check eligibility before completing registration. Consider Hyderabad only if the owner agrees. [Home region matters for Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm). Sign in, enable MFA and store recovery access with the owner.
3. Create a compartment for DairyFlow. Set budget alerts under Billing & Cost Management and review cost estimates before each creation. Alerts do not cap spending. Use only Always Free eligible resources. Avoid paid upgrades, trial-only features, extra volumes, public load balancers and paid DNS if the budget is zero. If capacity is unavailable, wait or reassess before accepting a paid plan.
4. Record the limits with the owner. [Oracle may reclaim idle compute](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) even with daily logins. [Free HeatWave](https://docs.oracle.com/en-us/iaas/mysql-database/doc/features-mysql-heatwave-service.html) has one-day automatic backup retention, automatic version upgrades and no point-in-time recovery. Do not rely on it as the only copy.

## 2. Create the network and Linux VM

1. In Networking → Virtual Cloud Networks use [Create VCN with Internet Connectivity](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/quickstartnetworking.htm). Review the proposed components, one public app subnet and one private database subnet. Enable DNS resolution. Remove any broad SSH ingress from the effective security lists.
2. In Compute → Instances → [Create instance](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/launchinginstance.htm), select Ubuntu 24.04 ARM64, Always Free eligible VM.Standard.A1.Flex and at most 2 OCPUs and 12 GB RAM across the free A1 pool. Use a 50 GB boot disk within quota, public subnet and public IP. Upload an SSH public key. Keep its private counterpart on the administrator's computer.
3. Restrict SSH TCP 22 to the administrator's current IP /32. Permit TCP 80 and 443 for Caddy in both the Oracle security rules and Ubuntu firewall. Preserve the instance's required default rules. Never expose 3306, 8888, 5173 or phone port 8080. Allow outbound HTTPS for certificates, package updates and SMSGate. Cloud mode needs no inbound connection to the phone.
4. Point an existing client domain or a hostname you control to the public IP. DNS and domain registration may have separate costs. In PowerShell connect with `ssh -i "PATH_TO_PRIVATE_KEY" ubuntu@PUBLIC_IP` after verifying the server fingerprint through a trusted channel.
5. Follow [release steps 1 and 2](README.md#1-prepare-a-versioned-release) in Bash, using `ubuntu` in place of `deploy` for this VM. Install [Temurin 25 for ARM64](https://adoptium.net/installation/linux/) and [Caddy](https://caddyserver.com/docs/install/) from signed repositories. Build on CI using Node 24 and JDK 25. Copy only the release archive and checksum. Retain the release path, `OPS=/srv/dairyflow/current/ops`. Skip the WireGuard installation and port rule for SMSGate Cloud. Keep Caddy stopped until the database and runtime start are verified.

## 3. Prepare one MySQL database

**Managed option.** In Databases → MySQL HeatWave → [Create DB system](https://docs.oracle.com/en-us/iaas/mysql-database/doc/creating-always-free-db-system.html) select Always Free, standalone, the same VCN and its private subnet. Save the DB administrator login in the owner's vault. Restrict TCP 3306 to the app VM's private IP /32 or app network security group. Wait for Active. Use the [private endpoint](https://docs.oracle.com/en-us/iaas/mysql-database/doc/connecting-db-system1.html) from the VM.

Use the endpoint DNS name that matches its certificate and the verified CA obtained from the database administrator. Follow the certificate import in [step 3](README.md#3-prepare-managed-mysql) with `DBHOST` set to that DNS name, `DBPORT=3306` and the actual HeatWave administrator in place of `doadmin`. Omit `defaultdb`. Require `mysql "${DBARGS[@]}" -u DB_ADMIN -p -e 'SELECT VERSION()'` to succeed with `VERIFY_IDENTITY`. If the assigned system certificate lacks a verifiable name or CA, arrange a supported certificate or use the same-host option below. Do not disable TLS verification for the VCN. Test Flyway against Oracle's actual engine version before importing records.

**Same-host fallback.** If managed service capacity, certificate setup or engine compatibility prevents the free deployment, run MySQL on this VM. This puts app and data on one machine and makes off-host backups especially important. Install a supported MySQL release for the chosen OS. Bind to loopback only. For Ubuntu's packaged server on a fresh host run:

```bash
sudo apt-get install -y mysql-server
sudo systemctl enable --now mysql
sudo ss -lntp | grep 3306
sudo mysql
```

Confirm only loopback is listening on MySQL ports. For this option only, use `DBARGS=(--host=127.0.0.1 --port=3306 --ssl-mode=REQUIRED)` in subsequent Bash commands. Use `jdbc:mysql://127.0.0.1:3306/dairyflow?sslMode=REQUIRED&connectionTimeZone=UTC` in the runtime file. No CA truststore step is needed for this same-host connection.

### Create the schema and users

Start with an empty schema. Confirm server and ownership. If the schema exists, stop and choose a separate staging name. Use an interactive database administrator session with history disabled. Run the following on the chosen database server with three distinct generated passwords. Use `127.0.0.1` as `APP_SOURCE_IP` for the same-host option and the VM's private IP for HeatWave. Verify the grants using the actual application connection. Never put secrets in Git, frontend files or command arguments.

```sql
CREATE DATABASE dairyflow CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'df_app'@'APP_SOURCE_IP' IDENTIFIED BY 'RUNTIME_SECRET' REQUIRE SSL;
CREATE USER 'df_migrate'@'APP_SOURCE_IP' IDENTIFIED BY 'MIGRATION_SECRET' REQUIRE SSL;
CREATE USER 'df_backup'@'APP_SOURCE_IP' IDENTIFIED BY 'BACKUP_SECRET' REQUIRE SSL;
GRANT SELECT, INSERT, UPDATE, DELETE ON dairyflow.* TO 'df_app'@'APP_SOURCE_IP';
GRANT ALL ON dairyflow.* TO 'df_migrate'@'APP_SOURCE_IP';
GRANT SELECT, SHOW VIEW, TRIGGER ON dairyflow.* TO 'df_backup'@'APP_SOURCE_IP';
```

For an existing centre, follow the [transfer checklist](README.md#4-choose-one-data-path-before-starting-java) before first start, including draining each offline queue. Use an empty target and keep the original database untouched. Never use a production dump for a simulation or test message.

## 4. Bootstrap and serve the app

1. Use [the two environment files and commands in step 5](README.md#5-start-privately-migrate-once-and-remove-elevated-access). Change port 25060 to 3306 for HeatWave, supply the verified DNS name and CA, or use the loopback URL above. The three database settings are `DB_URL`, `DB_USERNAME` and `DB_PASSWORD` in `/etc/dairyflow/runtime.env`. Use `df_app` there. Both SMS flags start false.
2. Keep the one-time `df_migrate` login and fresh-centre `ADMIN_EMAIL` and `ADMIN_PASSWORD` only in `/etc/dairyflow/migration.env`. Start privately, verify 24 successful Flyway versions and no reconciliation mismatches. Remove the override before the runtime restart. Never use demo seed data. Repeat the maintenance step without bootstrap credentials for later releases with migrations.
3. Use [the Caddy HTTPS instructions](README.md#6-serve-https-and-verify-the-browser). Confirm login, role restrictions, Marathi display and the configured centre name. The same domain serves React and `/api/v1`. Sign in again after backend restarts. Check the certificate in a real browser. Set up staff accounts and approved rates with the owner.
4. Before enabling any real SMS, test the backup and monitoring procedures below.

## 5. Automatic backups and monitoring

Generate a dedicated OpenPGP encryption key on an **offline recovery computer** with GnuPG. Use a strong passphrase and protect a second copy of the recovery key in the owner's vault. Check the fingerprint separately and monitor key expiry. Copy only the public recipient file to the VM. The SMS encryption key in step 6 needs a separate vault backup.

```bash
gpg --full-generate-key
gpg --list-keys --fingerprint
gpg --armor --output recipient.asc --export KEY_FINGERPRINT
scp recipient.asc ubuntu@PUBLIC_IP:
```

Choose a key with an encryption subkey. On the VM, run once:

```bash
OPS=/srv/dairyflow/current/ops
sudo apt-get install -y python3 gnupg mysql-client acl
sudo useradd --system --user-group --home-dir /var/lib/dfbackup --shell /usr/sbin/nologin dfbackup
sudo install -d -m 700 -o dfbackup -g dfbackup /var/backups/dairyflow
sudo setfacl -m u:dfbackup:--x /etc/dairyflow
sudo install -m 640 -o root -g dfbackup recipient.asc /etc/dairyflow/recipient.asc
sudo install -m 640 -o root -g dfbackup /dev/null /etc/dairyflow/backup.cnf
sudoedit /etc/dairyflow/backup.cnf
```

Use the following MySQL client file with a unique password and your real endpoint. For same-host MySQL use `host=127.0.0.1`, `ssl-mode=REQUIRED` and omit `ssl-ca`. Use a compatible MySQL client. Verify the DB login has access only to the intended centre.

```ini
[client]
host=PRIVATE_DB_HOST
port=3306
user=df_backup
password="BACKUP_SECRET"
ssl-mode=VERIFY_IDENTITY
ssl-ca=/etc/dairyflow/ca.crt
```

Install the timers. Change the two `OnCalendar` times in the installed backup timer for local shift times if needed. If the schema name differs, set `BACKUP_SCHEMA` in `/etc/dairyflow/backup.env`.

```bash
sudo install -m 644 "$OPS"/dairyflow-{monitor,backup}.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl start dairyflow-backup.service dairyflow-monitor.service
sudo journalctl -u dairyflow-backup -u dairyflow-monitor --since '10 minutes ago' --no-pager
sudo ls -lh /var/backups/dairyflow
sudo systemctl enable --now dairyflow-backup.timer dairyflow-monitor.timer
systemctl list-timers 'dairyflow-*'
```

- [Backup job](backup.py) streams a consistent dump through GPG, publishes only after both commands succeed and retains 30 days with at least two archives. The [timer](dairyflow-backup.timer) runs daily at 10:30 and 21:30 Asia/Kolkata and catches up after downtime. A failed job retries within its systemd limits. Check the journal and the latest archive timestamp. Before go-live arrange an independent encrypted copy after every shift to client-controlled off-host storage. This template writes locally. Storage, transfer and domain costs may apply.
- [Monitor](dairyflow-monitor.service) requests `/api/v1/health` every minute. The application queries MySQL. HTTP 503 signals a database outage, and a failed connection indicates the API could be down. Check `systemctl status dairyflow-monitor.service` and `journalctl -u dairyflow-monitor`. Add an external HTTPS uptime alert and archive-age alert for the owner. This timer records failures locally. It cannot report a powered-off VM on its own.
- [Application service](dairyflow.service) launches on boot and retries failed starts every 60 seconds. A bad credential or missing database still needs correction. Stop the service during maintenance if repeated failures occur. On staging, reboot the VM, verify HTTPS, check both timers and confirm the original balances and no duplicate receipts.
- Rehearse a restore before launch and monthly. On an isolated recovery machine with the private key, an empty schema and secure client credentials, run the following. Keep all SMS routes disabled. Verify the [reconciliation results](reconcile.sql) against the matching source snapshot, including every farmer balance. Use a new target after any failed import.

```bash
set -euo pipefail
gpg --decrypt ARCHIVE.sql.gpg | mysql --defaults-file=/secure/restore.cnf empty_recovery_schema
mysql --defaults-file=/secure/restore.cnf empty_recovery_schema < reconcile.sql
```

## 6. SMSGate Cloud Server

1. Verify owner and carrier approval for automated receipts. Review [TRAI requirements for bulk communications](https://www.trai.gov.in/advice-to-senders). The cloud operator processes farmer phone numbers and receipt details. Confirm data handling and farmer consent first.
2. On the client's powered Android phone, grant SMS permissions, enable [Public Cloud Server](https://docs.sms-gate.app/getting-started/public-cloud-server/), select Start Service and sign in or register. Save the Cloud username and password privately. Check the device ID and SIM slot. The Local Server credentials and IP are separate. Permit background operation and test after reboot. Cloud still needs the phone, internet and cellular service.
3. With owner approval, create the encryption key once **before saving any Cloud credentials**. The server needs the same key after every reboot and restore. The command refuses to overwrite an existing key. Store the key separately from SQL archives in the owner's vault.

```bash
sudo sh -c 'set -C; umask 077; openssl rand -base64 32 > /etc/dairyflow/sms.key'
sudo chown root:dairyflow /etc/dairyflow/sms.key
sudo chmod 640 /etc/dairyflow/sms.key
sudoedit /etc/dairyflow/runtime.env
```

Set these values in the server file only. Do not copy keys to React. Leave the temporary migration override absent. For a restored database, reconcile any previous live jobs and stop the original worker before reactivating either flag.

```ini
DAIRY_SMSGATE_CLOUD_ENABLED=true
DAIRY_SMSGATE_KEY_FILE=/etc/dairyflow/sms.key
DAIRY_ANDROID_SMS_ENABLED=false
```

4. Run `sudo systemctl restart dairyflow` and sign back in as administrator. Under **Settings → SMSGate**, choose **Cloud Server**, enter the Cloud username and password, then **Test connection**. This reads the account's active devices. It cannot prove SIM coverage or handset delivery. Choose the correct device ID and SIM and click **Save gateway**. Check **Enable receipt dispatch** in the centre settings and save that form. Verify the administrator name and dairy heading. Later Cloud password changes, device selection and SIM changes take effect on save. A blank password keeps the stored password for the same username. For **Local Server** configure a trusted private network path to the phone before testing its private IP address. Cloud settings are hidden in demo mode.
5. The two profiles are stored separately. Changing the selected gateway moves safely unsent jobs. Acknowledged or uncertain messages remain tied to the original provider. Switch back to check them. Pausing dispatch holds pending work and suppresses new receipts. See [receipt recovery](../android-sms.md).
6. With **separate approval for a live test**, use an isolated acceptance centre and a consenting recipient with their ten-digit Indian number. Choose **मराठी** and receipt consent. For a test chart of ₹38/L at 4.5% FAT and 8.5% SNF, save 10 L once. Confirm the ₹380 credit, पाळी, दुधाचा प्रकार, दर / लिटर, मिळालेली रक्कम and एकूण बाकी. Compare the receipt against the handset. Check Marathi glyphs, split SMS segments and charges. No private notes or weight should appear.
7. Open **Receipts**. Accepted means queued, Sent indicates a sending report and Delivered requires a delivery confirmation. Carriers may omit delivery reports. The worker polls for delivery, backs off on outages and supports manual **Check status** on the current route. A cloud request includes a 24-hour TTL. Review [SMSGate queue limits](https://docs.sms-gate.app/features/sending-messages/) and [status reports](https://docs.sms-gate.app/features/status-tracking/). Check the phone for Unknown before taking action. Never re-record a collection to repair a message.

## 7. Handover

Use the [daily operational checklist](maharashtra.md) and [rollback instructions](README.md#8-backups-monitoring-and-rollback). Require the client's acceptance of free-tier downtime risk. Keep the existing database intact during migration. Hand over the URL, staff accounts, vault recovery procedure, phone, UPS and a paper fallback for unsynchronized transactions. Production deployment is a separate owner decision.
