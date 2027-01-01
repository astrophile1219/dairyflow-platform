<p align="center">
  <img src="frontend/public/dairyflow.svg" width="56" alt="">
</p>

<h1 align="center">DairyFlow</h1>

<p align="center">
  <strong>Milk collection and farmer payments</strong> · GeeksforGeeks Build with Codex<br>
  <a href="docs/evidence/README.md">Screenshots and test results</a> ·
  <a href="docs/first-collection.md">Operator guide</a> ·
  <a href="docs/local-windows.md">Windows setup</a>
</p>

DairyFlow helps dairy centres in Maharashtra price cow and buffalo milk by quality, record deliveries and track what each farmer is owed. Operators can keep recording milk during an outage and sync when the connection returns.

<p align="center">
  <a href="docs/evidence/README.md"><img src="docs/evidence/overview.png" width="760" alt="DairyFlow demo showing morning and evening intake, attendance and outstanding balances"></a>
</p>

## Features

- **Collection and pricing** — Enter litres, fat and solids-not-fat (SNF). DairyFlow applies the approved cow or buffalo rate and saves it with the delivery.
- **Attendance and offline entry** — Track each milk type by shift. Queue deliveries during an outage and sync them when the centre reconnects.
- **Farmer accounts** — Review earnings, payments and outstanding balances. Export Excel or PDF statements and print individual or batch payment receipts.
- **Receipts** — Support English, Marathi and Kannada. Track automatic SMS receipts and retry failed deliveries through SMSGate.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, IndexedDB |
| Backend | Java 25, Spring Boot, Spring Security |
| Data | MySQL 8, Flyway |
| Integration & hosting | SMSGate for Android, Docker Compose, Nginx |

## Setup

For a local demo, install Docker with Compose v2 and open the repository root. The demo uses a separate database, sample farmers and **simulated SMS**.

1. Create a Git-ignored `.env.demo` file. Replace each placeholder with a different random alphanumeric password of 20–40 characters.

   ```dotenv
   DAIRY_DB_PASSWORD=<database-password>
   DAIRY_ROOT_PASSWORD=<root-password>
   ADMIN_EMAIL=admin@dairyflow.test
   ADMIN_PASSWORD=<admin-password>
   DAIRY_PROFILES=dev,demo
   DAIRY_SEED_DEMO=true
   DAIRY_PORT=5180
   ```

2. Start the demo and wait for the [health check](http://127.0.0.1:5180/api/v1/health) to succeed.

   ```sh
   docker compose -p dairyflow-demo --env-file .env.demo up -d --build
   ```

3. Open [DairyFlow](http://127.0.0.1:5180), sign in with your admin email and password, and select **Record milk**. Enter farmer ID `2` and try cow milk at 4.5% FAT and 8.5% SNF. The sample chart gives **₹380 for 10 litres**.

Stop with `docker compose -p dairyflow-demo --env-file .env.demo down`. Keep the volume and passwords for the next start.

For an empty centre, follow the [MySQL setup](docs/local-windows.md), [SMSGate guide](docs/android-sms.md) or [deployment runbook](docs/deployment/README.md).
