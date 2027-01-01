# DairyFlow project layout

## Where code lives

```text
backend/
  src/main/java/com/dipak/dairyflow/
    DairyFlowApplication.java
    config/          First administrator and opt-in demo initialization
    controller/      HTTP routes and request binding
    dto/
      request/       Validated inputs
      response/      Staff, SMS and statement outputs
    entity/          JPA mappings
    exception/       Controller advice for existing API error formats
    integration/     Gateway clients and simulated provider
    repository/      Staff, ledger, history, audit and workspace queries
    scheduler/       Receipt workers and status checks
    security/        Spring Security and login throttling
    service/         Use cases and transaction boundaries
    util/            Pricing, receipt formatting and retry policy
    validation/      Input rules
  src/main/resources/db/migration/
  src/test/java/com/dipak/dairyflow/
frontend/
  public/
  src/
    main.jsx
    app/             App, route configuration, navigation and record views
    features/
      auth/          Sign-in, profile and password forms
      collections/   Collection entry, history, filters, export and offline queue
      farmers/       Farmer forms, details and statement exports
      finance/       Payments, adjustments and printable payment receipts
      overview/      Dashboard and attendance
      rates/         Rate charts and matrix
      receipts/      SMS outbox
      reports/       Reports
      settings/      Centre, SMS and audit screens
    hooks/           Connectivity and history hooks
    services/        API and offline storage
    shared/          Reusable UI, localization, formatting and validation
    styles/          Application stylesheet
  tests/
docs/
  deployment/
  evidence/
```

Keep collection posting and receipt creation within the same transaction. The ledger repository supplies shared locking, balance and idempotency queries. Provider calls and status checks run separately. Authentication errors use the existing `code` response, while collection and settings errors retain their existing `message` format. The advice is scoped to keep unrelated endpoints and Spring Security responses unchanged.

## Java project in VS Code

Open `dairyflow-platform.code-workspace` or the repository root. Both configurations exclude ignored QA copies under `.local/` from Java import. Only `backend/pom.xml` should appear as a Maven project. If the Java Projects view still shows an old project, close obsolete source tabs, run **Java: Clean Java Language Server Workspace** from the command palette, then choose **Restart and delete** when prompted. This rebuilds the Java language server cache. Keep the project’s `.local/` folder, which also contains local setup files.

## Upgrade notes

Keep the existing database, gateway files and credentials. Normal startup still uses `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. If using optional aliases with the old application prefix, change the prefix to `DAIRYFLOW_` for `DB_URL`, `DB_USER`, `DB_PASSWORD`, `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `TEST_DB_URL`, `TEST_DB_USER` and `TEST_DB_PASSWORD`. Keep test settings pointed at disposable databases.

The executable is `backend/target/dairyflow-0.0.1-SNAPSHOT.jar`. Use `com.dipak.dairyflow.DairyFlowApplication` as the IDE entry point. See [Windows builds](local-windows.md), [HTTP tests](../backend/README.md), [deployment](deployment/README.md) and [verification](evidence/README.md).

## Data and synchronization

Flyway validates the migration history on startup. MySQL stores staff, farmers, charts, settings, ledger entries, receipts and audit events. H2 is used only in tests. Opening balances, adjustments and reversals remain part of the journal. Keep complete database backups including Flyway history and preserve the gateway encryption key separately.

The offline queue is scoped to the signed-in account and database identity. A replay keeps the original request key, approved chart and collection time. Use the same browser profile after reconnecting. Never reuse retired internal farmer IDs after a centre reset.

The UI tests internet connectivity independently of API health with a credential-free HEAD request to `https://www.gstatic.com/generate_204`. To change it, set `VITE_INTERNET_PROBE_URL` before building and allow the chosen HTTPS endpoint in the deployment's content security policy.
