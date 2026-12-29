# Automatic milk receipts through an Android SIM

For hosted operation follow [SMSGate Cloud setup](deployment/oracle.md#6-smsgate-cloud-server). Both modes use the SIM and can report Accepted, Sent and Delivered. A carrier receipt is required for Delivered.

## Switch between Cloud Server and Local Server on Windows

1. Use Java 25, run `mvn.cmd -f backend/pom.xml package` after code changes and start the frontend with `npm.cmd --prefix frontend run dev` if it is stopped.
2. From the project root run `.\backend\Start-WithMySql.ps1 -ConfigureSmsGate -JavaDirectory "$env:USERPROFILE\.jdks\openjdk-25.0.1"`. Enter the existing MySQL connection in the prompt. This mode allows device lookup and saving credentials. It suppresses new SMS receipts. Financial entries are real and persist. Suppressed receipts do not automatically replay.
3. On the Android phone grant SMS permission, confirm the SIM and start the selected service. For **Cloud Server**, use the Cloud login and an internet connection. For **Local Server**, use the separate Local login and the phone’s private URL, for example `http://192.168.1.45:8080`. The backend must reach it on a trusted LAN or private VPN. Local HTTP sends credentials and messages over that network. Never publish the phone’s port.
4. As administrator open **Settings → SMSGate → Gateway mode**. Choose the server and enter its credentials and SIM. Choose **Test connection**, check the device ID, then **Save gateway**. Both checks read the device list without sending SMS. Profiles are saved separately. A blank password keeps the saved password for that login and local URL. Preserve the Windows account-restricted file `.local/smsgate-cloud.key` separately from database backups. The same key is needed for a restored copy. Never commit or share it.
5. To activate live sending with owner and carrier approval, check pending jobs, consent and recipients first. Stop the setup backend with Ctrl+C. Run the same command replacing `-ConfigureSmsGate` with `-EnableSmsGate`. Previously eligible queued receipts may start immediately. Sign in again and check Settings → Enable receipt dispatch. Verify one authorized new collection in Receipts and on the receiving handset. Do not create fictitious financial entries in a real centre.

6. With the managed backend running, repeat step 4 to switch modes without restarting. Saving applies immediately to new and safely retryable messages. Check the old device for outstanding submissions before switching. Accepted, Sent and Unknown messages stay with their original gateway and SIM. Switch back for status checks. Replacing a device or account changes the route. Review its pending confirmations first.

The earlier switches `-ConfigureCloudSms` and `-EnableCloudSms` also work. The following file-based alternative is for installations that only use the original Local Server configuration. To switch in Settings, use the managed setup above and enter the Local credentials there once.

## Legacy Local Server on Windows

DairyFlow supports [SMS Gateway for Android (SMSGate)](https://sms-gate.app/) in **Local Server** mode. A Windows PC running the API and an Android phone on the same private network are enough. Both admin and operator saves use the selected SIM. No Twilio account or SMSGate cloud account is required.

## 1. Check the phone and plan

- The [local software is free](https://docs.sms-gate.app/pricing/). Your mobile network can charge for each segment of an SMS. Long or multilingual receipts may use several segments. Check plan limits, SMS credit and cellular coverage.
- Before using the number for business, confirm the carrier permits automated receipts. In India, [TRAI's guidance for senders](https://trai.gov.in/advice-to-senders) covers registration, headers and templates for bulk service and transactional messages. Farmer consent alone does not establish permission to use a personal SIM. If your carrier requires a registered route, use that route for production.
- Use a dedicated, locked phone where possible. Keep the phone charged and able to run the gateway in the background. Keep other users off the centre network. Default local HTTP sends credentials and private receipt details without transport encryption. Use an isolated protected network or a trusted encrypted connection. Never publish port 8080 or use a public IP, shared guest Wi-Fi or a port-forwarding service.
- The Android phone needs cellular SMS service. Internet access alone cannot send a SIM text. A remotely hosted backend requires a secure connection to the handset network.

## 2. Set up SMSGate

1. Follow the [official installation guide](https://docs.sms-gate.app/installation/) on an Android phone with a working SIM. Grant permission to send SMS and allow phone state access for SIM selection. Receiving SMS and webhooks are unnecessary for this workflow.
2. Connect the phone and PC to the same trusted Wi-Fi or LAN. On the phone open **Home → Local Server**, switch it on and tap **Start Service**. Leave the cloud server off. See [Local Server instructions](https://docs.sms-gate.app/getting-started/local-server/).
3. Identify the **local** URL, username and password shown on the phone. Reserve that IP for this phone on the router if possible. Verify the IP still belongs to the phone before reconnecting after a network change.
4. On the PC open the local URL followed by `/docs` to check reachability. For example, if your address is `http://192.168.1.45:8080`, open `http://192.168.1.45:8080/docs`. Use your own address. Never put credentials in a URL.
5. Check [SIM numbering](https://docs.sms-gate.app/features/multi-sim/). Use the one-based SIM number, normally 1 or 2. Check the selected line after moving SIMs. Use the same phone and SIM while receipts are pending.

## 3. Configure the Windows workspace

Open the DairyFlow project in VS Code. Run PowerShell from the folder containing `Start-DairyFlow.ps1`. For a fresh source checkout, follow the [build instructions](../README.md) first. Back up the database before upgrading an existing installation. Flyway applies V19 automatically on API startup.

```powershell
.\Configure-AndroidSms.ps1
.\Configure-AndroidSms.ps1 -Check
```

1. Enter your phone's local base URL with scheme and port. Omit `/docs` and `/message`.
2. Enter the Local Server username, SIM number and password. Use the hidden prompt. Keep credentials out of chat, screenshots, source files, command history, frontend variables and VS Code settings.
3. The script stores the address, SIM, username and [Windows-encrypted password](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/export-clixml) in the Git-ignored `.local/android-sms.xml`. Use the same Windows account and PC. Keep the entire folder private. Both launchers pass the gateway settings to the backend without changing user or machine environment settings.
4. Both commands check [gateway health](https://docs.sms-gate.app/features/health/) and request protected device information without sending an SMS. The public health page can work with a wrong password. Look for **SMSGate login verified**. The script verifies the SIM number when Android reports active slots. A warning about missing slots means you should check phone access permissions. A successful check does not establish carrier delivery.
5. If the phone's IP or credentials change, repeat the configuration and restart the API. Backend-only installations can use the [API configuration reference](../backend/README.md#automatic-sms-receipts).

## 4. Enable sending with the centre owner's approval

Save open work and let the offline queue finish syncing. Restarting the API briefly interrupts active sessions. As soon as sending is enabled, eligible pending Android jobs for the same SIM may resume. Review your queue first. Use a separate test centre and your own authorized receiving number for the first check.

**For your own MySQL server on port 3306**, stop the foreground backend with Ctrl+C, leave MySQL running and use the following from the project root. Adjust the JDK path if needed. Enter the same database connection and password as before. Keep the frontend running, or start it in a second terminal with `npm.cmd --prefix frontend run dev`.

```powershell
.\backend\Start-WithMySql.ps1 -EnableAndroidSms -JavaDirectory "$env:USERPROFILE\.jdks\openjdk-25.0.1"
```

For practice, use `-SimulateSms` in place of `-EnableAndroidSms`. Both modes save real journal entries in the chosen database. A simulated receipt stays simulated. Omitting both switches disables sending.

**For the separate managed centre on port 33317 only**, use `.\Start-DairyFlow.ps1 -RestartApi -EnableAndroidSms -OpenDashboard`. This launcher uses a different database.

1. Sign in as an administrator at [DairyFlow](http://127.0.0.1:5173/). Refresh or reopen the page if necessary. In **Settings**, verify the Android SIM number, select **Enable receipt dispatch**, then **Save**. This setting may already be on. A configured SIM label does not guarantee phone connectivity.
2. Open **Farmers → View → Edit**. Verify the registered Indian mobile number has exactly ten digits. DairyFlow adds +91. With the farmer's agreement, select **Receipt consent** and **Save**.
3. Sign in as admin or operator. Open **Record milk**, choose a farmer and confirm **Automatic SMS receipt** shows **Queued after save or sync**. The staff mobile in **My profile** is for contact information. The phone's SIM supplies the sender number.
4. On future cold starts, include `-EnableAndroidSms` to enable the gateway. Running the launcher without switches while the API is already running does not change the current mode.

To stop live sending, pause dispatch in **Settings** and save. To disable the gateway entirely, restart the same backend without the enable switch. For your own MySQL server, use Ctrl+C and repeat the custom MySQL command without `-EnableAndroidSms`. For the managed centre only, use `.\Start-DairyFlow.ps1 -RestartApi`.

Pausing cannot recall a message already submitted. Previously suppressed, simulated and pre-Android receipts are never automatically sent through SMSGate.

## 5. Verify one new collection

1. Use an authorized test number on a second handset. A real save changes the ledger, so use a test database with an approved rate or the next genuine collection. Practice mode cannot verify live SMS.
2. Enter litres, FAT and SNF matching the rate chart. Review the amount. Choose **Save collection** once. Offline saves wait for successful server synchronization.
3. Open **Receipts** and refresh after a few seconds. The API checks the outbox every five seconds. Find the matching receipt and check its attempts. Compare the details with [SMSGate history](https://docs.sms-gate.app/features/status-tracking/) on the phone and verify the selected SIM.
4. Confirm the receiving handset shows the saved centre name, shift, collection time, milk type, litres, FAT/SNF, rate, earnings and balance. The text ends with **Regards,** and the administrator’s profile name. The internal receipt ID and weight are omitted. The aligned layout uses spaces, so spacing can vary by phone font. The carrier may bill the receipt as multiple segments. Check the sender against the intended SIM. Confirm with a second staff role using a different valid collection if desired. Reprinting a receipt does not trigger a new text.

| Receipt state | What to do |
| --- | --- |
| Suppressed, zero attempts | Check the stated reason, centre dispatch, consent, number and startup switch. Changes apply to new saves. |
| Simulated | The demo provider ran. No SMS left the application. |
| Pending | Queued, Sending or Accepted. Accepted means the gateway has the request. Allow time for processing. |
| Failed | Inspect **History** for attempts, time, server, SIM and failure reason. Correct network, credentials or service issues. New eligible jobs retry automatically after 10, 20, 40 seconds and so on, up to 15 minutes between attempts. There is no one-day cutoff. |
| Unknown | A response was lost or the worker was interrupted. Choose **Check status** on the original route and inspect outgoing history on the phone. A missing ID alone cannot prove the SMS was never sent. DairyFlow does not resend an uncertain submission. |
| Sent | The provider reported sending. A delivery report may never arrive. A missing report alone never triggers another SMS. |
| Delivered | The gateway reported delivery. |
| Resolved | Someone stopped retries manually. This retains history and does not cancel any message already at the gateway. |

**Retry** requests the next attempt now. **Retry All** includes all eligible failed SMS on the active route, including those outside the displayed filters. Review the count and confirm. Both actions require dispatch to be enabled. **Resolve** closes a failed or uncertain job after a manual check. Never record a second collection to repair SMS. Switching off dispatch pauses queued work and suppresses new notices. Keep it enabled during a temporary outage. Revoked consent, deleted farmers, changed phone numbers and reversed collections can invalidate a pending receipt.

DairyFlow uses a durable outbox, looks up each submission ID before sending and requests carrier delivery reports. A confirmed terminal gateway failure permits a fresh ID. Temporary connectivity failures preserve the ID. Sent reports are polled for seven days and can be checked manually later. Uncertain and accepted requests remain available for tracking. No application can promise exactly-once carrier delivery. Check the handset and the [SMSGate status guide](https://docs.sms-gate.app/features/status-tracking/) when the outcome is unclear.

V24 preserves the last known status and cumulative attempt count for pre-upgrade notices. Detailed history starts at upgrade. Pre-upgrade failures stay available for manual review before requeueing.

## Test without a phone

Use only a disposable MySQL database. The simulated provider records real financial entries in that selected database. Create its first admin, enable receipt dispatch, set up a farmer with consent and an approved rate. Start the API with `-SimulateSms`. To force an outage, set `$env:DAIRY_MOCK_FAIL='true'` in that test PowerShell session before starting. Save two distinct milk entries and check the ledger and **Receipts → History**. Try **Retry** and **Retry All**. Stop the test API, run `Remove-Item Env:DAIRY_MOCK_FAIL` and restart with `-SimulateSms` against the same disposable database. Wait up to a minute for **Simulated**. Verify each collection and credit appears once. This checks software recovery without any carrier traffic.
