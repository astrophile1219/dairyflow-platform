# Run DairyFlow on Windows

Run PowerShell from the repository root. Use Java 25, Maven or the bundled wrapper, Node.js 24 with npm, and MySQL Server 8. Use a separate browser profile for each centre. Sync outstanding offline work before switching databases.

## Build once and after updates

Stop the running app before packaging. Windows locks the running JAR. Leave your MySQL service running.

```powershell
mvn.cmd -f backend/pom.xml package
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
```

If Maven is unavailable, run `.\mvnw.cmd package` inside `backend` for the first command. Return to the repository root before continuing. If Maven uses the wrong JDK, set `$env:JAVA_HOME` to your JDK 25 folder in this terminal.

## Existing MySQL service on port 3306

Check that MySQL is listening. The second command should return `True`. Substitute the installed service name if it differs.

```powershell
Get-Service -Name MySQL80
Test-NetConnection 127.0.0.1 -Port 3306 -InformationLevel Quiet
```

### 1. Choose your database

**Existing centre** — Use its database, user and administrator. Skip the SQL below. Back up the database and confirm the destination before an upgrade.

**New centre** — Create an empty schema and a dedicated account in the MySQL client. Substitute a private password and use unused names. Stop on any name conflict. Flyway creates the tables on startup.

```sql
CREATE DATABASE dairyflow_db CHARACTER SET utf8mb4;
CREATE USER 'dairyflow_user'@'127.0.0.1' IDENTIFIED BY '<unique-database-password>';
GRANT ALL PRIVILEGES ON dairyflow_db.* TO 'dairyflow_user'@'127.0.0.1';
```

### 2. Save the connection once

```powershell
.\backend\Start-WithMySql.ps1 -SaveConnection
```

| Prompt | Input |
| --- | --- |
| `DB_URL` | `jdbc:mysql://127.0.0.1:3306/dairyflow_db?connectionTimeZone=UTC` |
| `DB_USERNAME` | `dairyflow_user` or your MySQL account |
| `DB_PASSWORD` | Enter the matching password at the hidden prompt. |

The launcher verifies the connection and encrypts all three values in `.local/mysql-connection.dpapi` for your current Windows account. Repeat to change the saved profile. Add `-PromptForConnection` to a start command for a one-time override. Keep credentials out of Git and frontend variables.

### 3. Start the backend and frontend

Choose **one** command. A new centre prompts for an administrator email and a separate password of at least 12 characters, up to 72 UTF-8 bytes. Use `-FirstAdmin` only for initial setup.

| Purpose | Command |
| --- | --- |
| First administrator, empty database | `.\backend\Start-WithMySql.ps1 -FirstAdmin -WithFrontend` |
| Normal start with sending disabled | `.\backend\Start-WithMySql.ps1 -WithFrontend` |
| Disposable test database, simulated receipts | `.\backend\Start-WithMySql.ps1 -WithFrontend -SimulateSms` |
| Configure a gateway without sending | `.\backend\Start-WithMySql.ps1 -WithFrontend -ConfigureSmsGate` |
| Approved live gateway | `.\backend\Start-WithMySql.ps1 -WithFrontend -EnableSmsGate` |

All modes save financial entries in the selected database. Live mode may resume pending deliveries immediately. Follow the [SMSGate guide](android-sms.md) before enabling it.

Open [DairyFlow](http://127.0.0.1:5173/) after **Started DairyFlowApplication** appears. Check [backend health](http://127.0.0.1:8888/api/v1/health) and [frontend proxy health](http://127.0.0.1:5173/api/v1/health). Both exercise the database connection. Sign in and follow the [first collection guide](first-collection.md).

To run the services separately, omit `-WithFrontend` and use `npm.cmd --prefix frontend run dev` in a second terminal. To stop, let the queue sync and press **Ctrl+C** in each running terminal. Restart with the appropriate command above.

## Alternative managed centre on port 33317

The root launcher initializes a **separate database** in `.local/centre/mysql`. It does not import data from port 3306. After building, run the following in a private terminal.

```powershell
.\Start-DairyFlow.ps1 -OpenDashboard
.\Start-DairyFlow.ps1 -ShowLogin
```

The second command reveals the initial credentials. Use **Change password** after signing in. Later starts need only the first command. Use `.\Start-DairyFlow.ps1 -RestartApi` to restart the managed API. Protect `.local/centre/credentials.xml` and the database directory. Never delete them to fix a startup error.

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
