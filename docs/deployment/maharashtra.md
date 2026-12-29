# DairyFlow in Maharashtra

For hosted SMSGate Cloud, follow [the Cloud activation procedure](oracle.md#6-smsgate-cloud-server). Skip the Local Server, IP and VPN checks below for Cloud. Verify internet connectivity, registered device, SIM and phone service before each shift.

## Choose a host

Use the client's actual connection to test sign-in, collection save, export and reconnect during both shifts. Use synthetic data in staging. Verify the Asia/Kolkata business date and Marathi receipts on the actual handset. Agree how much downtime and how many unsaved entries the owner can tolerate.

- **Zero hosting budget.** Try [Oracle Mumbai](https://docs.oracle.com/en-us/iaas/Content/General/Concepts/regions.htm) if available. Serve React and Java 25 together on one Always Free A1 VM with private MySQL HeatWave. Rehearse all migrations before transferring data. [Oracle can reclaim idle compute](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) even when people log in daily. The [free database](https://docs.oracle.com/en-us/iaas/mysql-database/doc/features-mysql-heatwave-service.html) auto-upgrades, retains automatic backups for one day and lacks point-in-time restore. Keep independent encrypted exports after each shift and exercise a full restore to a new database before trusting it with money.
- **Daily client operations.** Prefer a paid VM and managed MySQL over a private connection in an Indian region. Use the [Bengaluru guide](README.md) or price [Lightsail in Mumbai](https://aws.amazon.com/lightsail/pricing/) with an encrypted managed database. Verify service availability, current pricing and supported MySQL version before buying. One app VM remains a single point of failure. Keep release artifacts, keys and a recovery guide outside the VM. Set external uptime, database, storage and backup alerts with a named responder.
- **If connectivity fails frequently**, consider operating the existing centre installation on a dedicated local computer with a UPS, secured LAN, phone on the same network and tested encrypted off-site backups. Verify it can run through a WAN failure. Use one authoritative database. Never run two independent writable centres or split transactions between them.

## Before the first live shift

Have the owner confirm the SMS route and the permitted use of the SIM with the carrier. For bulk service communications, review [TRAI sender registration, header, template and consent requirements](https://www.trai.gov.in/advice-to-senders) with the provider. Consider a registered Indian business SMS service for long-term use. This needs a separate adapter and provider approval. Never enable two senders for one receipt.

For SMSGate use a dedicated, powered phone with an active SMS plan, cellular signal and screen lock. Permit background operation under SMSGate → Settings → System. Verify [Local Server](https://docs.sms-gate.app/faq/local-server/) with the screen locked and after a reboot. A hosted backend also needs a working internet connection and private tunnel to the phone. Keep port 8080 private. Test both Wi-Fi and mobile data with the VPN. A SIM can have SMS service while data is disconnected, leaving the hosted API unable to submit new requests.

## Morning and evening checklist

1. Before collection, sign in and check the centre, date, shift and active rate. Inspect **Offline Queue** on every desk. Never clear browser data or change the website address while items are pending.
2. Verify the configured SIM and SMSGate service. For the local Windows installation run `.\Configure-AndroidSms.ps1 -Check` from the project root. For hosting, test the authenticated device route from the server as in [step 7](README.md#7-connect-smsgate-privately). This verifies connectivity only. Check the previous shift's outbox. Review the first authorized receipt against the phone's outgoing list.
3. If the phone goes offline, continue recording milk when the backend is reachable. Keep the configured gateway enabled. Turning off receipt dispatch or unconfiguring the provider can suppress new notices. For **Retrying**, restore phone power, service, data and VPN. For **Unknown**, check the original phone and use DairyFlow's status lookup before considering a resend. **Accepted** means gateway acknowledgement. **Failed** needs investigation. Never record the collection twice to repair messaging.
4. If the site goes offline, confirm each collection appears in the original browser's offline queue. Wait for sync and check the ledger before re-entering anything. Defer payments until online. If the queue is unavailable, use a numbered paper log and reconcile it before posting. Do not clear the browser.
5. After the shift, reconcile collection count, litres and payments. Confirm offline queues are empty, investigate outstanding notices and verify the encrypted backup. Record the time of the last successful restore exercise. Check a restore monthly and before upgrades.

## Optional private outbox check

Run [sms-queue.sql](sms-queue.sql) with a read-only MySQL login. Use the same database time zone as DairyFlow. The query returns only aggregate counts for live Android SMS. Run it at shift boundaries or connect it to an existing monitoring tool. Investigate any waiting over ten minutes, expired claims or Unknown statuses. Compare cumulative failures with the previous shift. Suppressed, simulated and accepted notices are excluded. Also check Settings and the Receipts page because a disabled gateway can produce zero queued jobs. The query does not schedule or send alerts.
