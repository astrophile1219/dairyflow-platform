# Automatic receipts with SMSGate

Use the [local demo](../README.md#setup) to test without a handset. For live operation, an Android phone sends SMS from the selected SIM. The staff mobile in **My profile** is a contact number.

## Choose the connection

| Mode | What needs to be reachable |
| --- | --- |
| Cloud Server | The backend and phone both need internet access. Use the Cloud credentials from the phone. See [hosted setup](deployment/oracle.md#6-smsgate-cloud-server). |
| Local Server | The backend must reach the phone over a trusted private network or VPN. Use the Local credentials and base URL, for example `http://192.168.1.45:8080`. Local HTTP carries sensitive information. Never expose the device port publicly. |

[Install SMSGate](https://docs.sms-gate.app/installation/), grant SMS and phone permissions, select the [SIM slot](https://docs.sms-gate.app/features/multi-sim/) and start the selected service. Keep the phone charged with cellular service and allow the gateway to run in the background. Confirm owner approval, recipient permission, [sender requirements](https://trai.gov.in/advice-to-senders), carrier terms and multipart costs before live use.

## Connect a Windows centre

1. Follow the [build and database steps](local-windows.md). Finish syncing, review pending jobs and stop the app. Leave MySQL running.
2. From the project root, run `.\backend\Start-WithMySql.ps1 -WithFrontend -ConfigureSmsGate`. This mode allows setup and suppresses sending. Entries still affect the ledger. Suppressed receipts do not replay automatically.
3. As administrator open **Settings → SMSGate → Gateway mode**. Select the server, enter the matching credentials and SIM, choose **Test connection**, verify the device ID and select **Save gateway**. These checks read device details without sending a message.
4. Protect `.local/smsgate-cloud.key` separately from the database backup. The encrypted profiles need the same key after a restore. Keep all secrets off Git and out of browser configuration.
5. After approval, stop setup mode and run `.\backend\Start-WithMySql.ps1 -WithFrontend -EnableSmsGate`. Eligible queued jobs may resume immediately. Omit the live switch to start with sending disabled.

Local and Cloud profiles are saved separately. In live mode, changing the selected gateway in Settings takes effect without restarting. Keep the original route and SIM available to reconcile accepted, sent or uncertain messages. Check the phone before switching accounts or devices. A blank password keeps the saved password for an unchanged login and Local URL.

## Verify delivery

Check the farmer’s ten-digit mobile number, preferred language and the selected SIM. Use an authorized test centre or a genuine delivery. Save once and open **Receipts → History**. Offline entries must sync first. Confirm the actual SMS on the receiving handset.

The message uses the saved centre name, date, shift, time, milk type, litres, FAT, SNF, rate, earnings, balance and administrator name. Reprinting does not send another SMS. An SMS failure does not cancel the saved collection.

## Receipt status and recovery

| Receipt state | What to do |
| --- | --- |
| Suppressed, zero attempts | Check the stated reason, registered number and startup switch. Changes apply to new saves. |
| Simulated | The demo provider ran. No SMS left the application. |
| Pending | Queued, Sending or Accepted. Accepted means the gateway has the request. Allow time for processing. |
| Failed | Inspect **History** for attempts, time, server, SIM and failure reason. Correct network, credentials or service issues. New eligible jobs retry automatically after 10, 20, 40 seconds and so on, up to 15 minutes between attempts. There is no one-day cutoff. |
| Unknown | A response was lost or the worker was interrupted. Choose **Check status** on the original route and inspect outgoing history on the phone. A missing ID alone cannot prove the SMS was never sent. DairyFlow does not resend an uncertain submission. |
| Sent | The provider reported sending. A delivery report may never arrive. A missing report alone never triggers another SMS. |
| Delivered | The gateway reported delivery. |
| Resolved | Someone stopped retries manually. This retains history and does not cancel any message already at the gateway. |

**Retry** requests the next attempt now. **Retry All** includes all eligible failed SMS on the active route, including those outside the displayed filters. Review the count and confirm. Both actions require a matching gateway and SIM for live jobs. **Resolve** closes a failed or uncertain job after a manual check. Never record a second collection to repair SMS. Keep the gateway configured during a temporary outage. Deleted farmers, changed phone numbers and reversed collections can invalidate a pending receipt.

DairyFlow uses a durable outbox, looks up each submission ID before sending and requests carrier delivery reports. A confirmed terminal gateway failure permits a fresh ID. Temporary connectivity failures preserve the ID. Sent reports are polled for seven days and can be checked manually later. Uncertain and accepted requests remain available for tracking. No application can promise exactly-once carrier delivery. Check the handset and the [SMSGate status guide](https://docs.sms-gate.app/features/status-tracking/) when the outcome is unclear.

V24 preserves the last known status and cumulative attempt count for pre-upgrade notices. Detailed history starts at upgrade. Pre-upgrade failures stay available for manual review before requeueing.

## Test without a phone

Use only a disposable MySQL database. The simulated provider records real financial entries in that selected database. Create its first admin, register a farmer and publish an approved rate. Start the API with `-SimulateSms`. To force an outage, set `$env:DAIRY_MOCK_FAIL='true'` in that test PowerShell session before starting. Save two distinct milk entries and check the ledger and **Receipts → History**. Try **Retry** and **Retry All**. Stop the test API, run `Remove-Item Env:DAIRY_MOCK_FAIL` and restart with `-SimulateSms` against the same disposable database. Wait up to a minute for **Simulated**. Verify each collection and credit appears once. This checks software recovery without any carrier traffic.

## Earlier file-based Local Server setup

For installations using `.local/android-sms.xml`, run these commands in the project root on the same Windows account.

```powershell
.\Configure-AndroidSms.ps1
.\Configure-AndroidSms.ps1 -Check
```

Enter the private base URL without `/docs` or `/message`, username, SIM slot and password. The script stores a Windows-encrypted password. Check for **SMSGate login verified**. A public health response alone does not prove login or delivery. Repeat these steps and restart the API if the phone address changes.

- Existing MySQL service on 3306 — use `.\backend\Start-WithMySql.ps1 -WithFrontend -EnableAndroidSms`.
- Separate managed centre on 33317 — use `.\Start-DairyFlow.ps1 -RestartApi -EnableAndroidSms -OpenDashboard`.

Use one gateway mode at a time. To switch servers inside Settings, enter the Local credentials once through the setup workflow above. Stopping the backend cannot recall a message already accepted by the phone.
