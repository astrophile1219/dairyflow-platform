# DairyFlow from an empty centre

Publish a rate, register the farmer, then record the milk. Record a payment only when you actually pay the farmer.

## 1. Open your centre

Open [DairyFlow](http://127.0.0.1:5173) and sign in as the administrator. See [setup and sign-in](../README.md) for the correct startup method for your database.

**Overview** shows the centre's totals. An empty centre shows zero. On a phone, open the menu in the top left to find the screens below. You can change the display language at the top of the screen.

### Check attendance

The dashboard starts on **Today**. Choose **Last 7 days** or **Last 30 days** to include earlier dates. Each range ends today in India. Intake, prices, trend, breakdown and recent entries follow that range. The active headcount and outstanding balance always reflect current records.

Administrators and operators can open **Morning** or **Evening** and select **Pending** or **Collected**. Search by farmer code, name, mobile or date. Each eligible farmer has one requirement per registered milk type in each shift. A farmer registered for both who supplies cow milk twice in the morning has two deliveries and one completed morning requirement. The roster shows **Partially completed (1/2)** with buffalo pending. Buffalo milk finishes that morning. Evening starts separately at 0/2.

A partially complete farmer appears in both relevant lists. Totals count milk requirements. The eligible farmer count counts people once in the selected period.

A saved reversal removes that delivery from attendance and intake. If another unreversed delivery of the same type remains in the same shift, the farmer still counts as collected. A queued offline record counts after synchronization. On phones, tap the menu icon again, tap outside the panel or use Escape to close the menu.

## 2. Set the live milk price

### Use exact prices from a rate sheet

1. As administrator open **Rate charts**, choose **Cow** or **Buffalo**. The same chart applies to both shifts. Select **New chart version**. An existing saved draft for that milk type takes precedence over the selected published version. Check **Effective from** in Indian local time.
2. Enter rupees per litre at each FAT row and SNF column. Use **Add** for additional readings. A blank cell has no price. Unpriced pairs cannot be saved as collections. Publishing a version replaces the whole chart for that milk type from its effective time, so include every supported price.
3. Alternatively, select **CSV**. Paste a rectangular table from Excel with its headers, upload CSV or TSV, or enter three-column rows such as `3.50,8.50,38.00`. For an Excel workbook, copy cells or save as CSV first. Use plain prices with up to two decimals. The limit is 5,000 priced pairs and 100,000 characters. For a sparse table exceeding 10,000 grid positions, use three-column CSV in the live editor.

   ```csv
   FAT / SNF,8.4,8.5,8.6
   3.5,37.58,38,38.42
   4.0,41.33,41.75,42.17
   ```

4. Select **Matrix** to inspect the table. **Apply %** changes all filled cells, rounding each to paise. Enter `2` for a 2% increase or `-2` for a 2% decrease. **Undo** reverses the last adjustment before the next edit.
5. **Save draft** keeps the prices for later. **Publish version** opens a review with the effective time, prices and Excel export. Only **Confirm publish** approves the version. Repeat for the other milk type as needed. Prices on previously saved collections remain unchanged.

Previously approved formula versions still apply until superseded. The most recent applicable version wins. Publishing a later exact chart for one milk type switches that milk type back to exact matching. If two applicable versions start together, the one published last wins.

## 3. Register a farmer

1. Go to **Farmers → Add farmer**.
2. Enter **Name**, **Farmer ID**, **Mobile** and **Village**. Enter the full unique code, such as `1`, `01` or `A-12`. DairyFlow keeps the leading zeros. Use up to 24 English letters, digits, hyphens or underscores and start with a letter or digit. Enter exactly 10 mobile digits (0–9), without +91, spaces or punctuation. An administrator must verify and correct any older number that includes a country code before messaging.
3. Choose **Milk type**. Select **Both** if the farmer supplies cow and buffalo milk. Choose the farmer's **Language** for receipts.
4. Set **Status** to **Active**. Select **Receipt consent** if the farmer agrees to receive receipt messages.
5. Click **Save**. The confirmation includes the assigned farmer ID. Write it down or search **Farmers** using the saved name, ID or mobile digits. If you see a duplicate mobile message, find the existing farmer before trying again.

### Automatic SMS receipts

1. Follow the [Android SMS setup guide](android-sms.md) once for the centre. The selected Android SIM sends receipts for both administrators and operators.
2. Verify the SIM number in **Settings**. Your number in **My profile** is a staff contact.
3. In **Settings**, check **Enable receipt dispatch** when a provider is configured. Record the farmer's consent under **Farmers**.
4. Review **Automatic SMS receipt** on the collection form. Saving queues an eligible receipt. Offline entries wait for a successful server sync. Reprinting or retrying the same collection will not send a second SMS.
5. Check **Receipts**. **Simulated** means no text was sent. **Suppressed** includes the reason when available. **Accepted** means the gateway accepted the request. Check SMSGate history and the receiving handset for delivery. For **Unknown**, check the phone before considering any resend.

Enter the measured litres under **Quantity**. The price is calculated from litres. To change the SMS heading, save **Centre name** in **Settings**. Sign in as administrator and update **My profile → Name** to change the signature for future receipts.

The receipt uses the farmer's registered mobile when the server saves the collection. If the number changes before dispatch, the live worker withholds the message. Check the number in **Farmers** before recording milk. There is no separate Send step.

### Export a farmer statement

1. Open **Farmers**, search by name or ID and click **View**. Check the name and ID, then choose **Export report**. Both Administrators and Operators can export.
2. Leave both dates blank for all recorded history. Set **From Date**, **To Date** or both for an inclusive period in centre time. The report is independent of filters and pages in the collection log.
3. Select **Export Excel** for a workbook with Summary, Collections, Payments and Adjustments sheets, or **Export PDF** for a printable statement. Save these files privately because they include contact and payment information.

The report uses the current profile, including a previously saved address if available. Confirmed collections show their original rates. A reversed entry remains visible but no longer contributes to collection or payment totals as of the end date. The opening balance carries earlier transactions forward. Net adjustments include opening entries, corrections and reversals of transactions from earlier periods. The closing balance equals opening balance plus milk earnings and net adjustments minus payments. Synchronize offline collections before exporting to include them.

## 4. Record a delivery

1. Open **Collections** or click **Record milk** from another page. Enter the exact farmer code, including any leading zeros, or enter a name. Check the name and code shown below the field. For shared names, choose the correct code from the suggestions.
2. Check **Milk type**, **Shift** and **Date and time**. The form selects the milk type for farmers registered for only one type. Record different milk types as separate deliveries.
3. Enter **Fat %**, **SNF %** and **Quantity** in litres. The published rate appears under **Rate / L** and the amount updates under **Total payable**. For an exact chart, expand **Rate matrix** to see the highlighted price or select **Approved readings**. With the reference charts, 10 litres of cow milk at 4% FAT and 8.5% SNF earns ₹417.50. The same volume of buffalo milk at 6.5% FAT and 9.5% SNF earns ₹580. Changing the shift leaves these amounts unchanged.
4. Press **Enter** to move from the farmer to fat, SNF and quantity. Check the rate and payable amount before saving.
5. If a warning appears, check whether this farmer already supplied the same milk type in this shift today or on the selected date. Check the collection log and offline queue. Save again only for a separate delivery.
6. Review **Automatic SMS receipt** and add optional **Notes**. Click **Save collection** once. While online, **Save & print** also opens the browser print dialog after the credit is saved. Canceling the print dialog keeps the credit.
7. Check the quantity, rate, amount and outstanding balance on the receipt. Use **Print receipt** to print another copy without posting another credit. Click **New collection** for the next delivery. For offline entries, reopen the receipt from the log after syncing to print it.

If **Approved readings** is visible, an exact chart still applies at the delivery time. Check the milk type and effective date in **Rate charts**. Ask the administrator to check the approved chart if the pair is missing. Always enter the measured quality.

### Find a collection or download the log

Open **Overview → Morning intake** or **Evening intake** to see the selected period for that shift. The new collection form starts on that shift too. The summaries exclude reversed deliveries and weight fat and SNF by litres.

Open **Collections → Collection log** in either role. It starts on **All entries**. Choose **Today**, **Yesterday**, **This week** (Monday through today), **This month** or **Custom date range**. Both endpoints are included. **Both** includes cow and buffalo deliveries from all farmers. Sort by date, farmer, quantity or amount. Use **Previous** and **Next** for pages of 20. **Reset filters** returns to the latest entries across all dates.

Every saved delivery appears in **Collections** after synchronization. Find it by farmer code, name or receipt number, or filter by date, milk type and shift. Select the receipt number to reopen it. Cow and buffalo totals use all matching pages and exclude reversed entries.

While online, administrators can choose **Export all to Excel** to download the complete saved history, even with filters applied. Operators can choose **Export today to Excel** for today's entries. Each file is a snapshot with original rates, amounts and a status that identifies reversed entries. Download again for newer deliveries.

## 5. Check what the centre owes

Open **Farmers → View**. **Back to farmers** keeps your directory filters. The overview shows total milk and earnings, litres per eligible day including days without deliveries, and FAT and SNF weighted by litres. Choose a trend to see daily or monthly litres, monthly earnings, payments or month-end balances. The current month shows the balance to date.

- **Collections** and **Receipts** show delivery history. Counts include reversed entries. Volume, earnings and completed requirements exclude them.
- **Attendance** shows each shift and milk type from registration. Recorded inactive days are excluded. Today’s missing requirements remain pending until midnight in India.
- **Payments** shows farmer payments including reversed items. **Adjustments** shows opening balances, corrections, deductions and reversals. Payments apply to the account. Individual deliveries have no separate payment allocation.
- A positive balance is money the centre owes the farmer. The administrator’s **Ledger** shows all financial entries.

## 6. Record a payment

1. After paying the farmer by your usual method, open **Payments → Record payment** as administrator or operator.
2. Choose the farmer. Enter the amount paid and a note, such as a cash voucher number or bank reference.
3. Click **Record payment**. Check the farmer, negative balance change, estimated closing balance and reference. Choose **Edit** to make corrections or **Confirm entry** to post. This records a payment you made outside DairyFlow. For example, a ₹150 payment against ₹380 leaves ₹230 outstanding.
4. Check the payment and closing balance in **Payments**. Operators see their own payments today. Administrators see the full history. The app rejects a payment above the outstanding amount.

## Other tasks

| When you need to… | Where to go |
| --- | --- |
| Review one day's work | In **Reports**, choose a period or set **From Date** and **To Date**. Filter by farmer, receipt number, shift or milk type. Switch the trend between litres and amount. Choose **Daily procurement**, **By farmer** or **Individual entries**. Select a receipt to open it. **Export CSV** downloads the matching unreversed deliveries. |
| Find a receipt | Open **Receipts**, find the delivery and select **View**. Normal operation retains printable receipts. External delivery is disabled until a provider is configured. **Suppressed** means dispatch was withheld, for example because consent was missing. **Retry** is available for failed jobs. |
| Work during a connection outage | Open the desk and sign in while online first. Record milk for an existing farmer using a previously loaded chart. Keep browser storage intact. Return to the same account, browser profile and centre. **Offline queue** stores each delivery first and retries automatically on reconnect while the app is open. Sign back in if the session expires. Only confirmed entries affect balances and attendance. Select **Synchronize** for an immediate retry. Use **Review** to resolve rejected entries. Check the receipt before entering another delivery. Farmer registration and payments require a connection. |
| Bring forward an existing balance | Before posting the farmer's first transaction, use **Ledger → Ledger adjustment → Opening**. Enter the amount owed and the reason. |
| Correct an incorrect posting | As administrator, use **Ledger → Ledger adjustment → Reversal**, select the original entry and give a reason. Check the balance before posting the correct entry. |
| Change farmer details | As administrator, open **Farmers → View → Edit** and set **Status** to **Inactive**. Choose **Active** to resume. |
| Remove a farmer | Synchronize all devices and settle the balance first. As administrator use **Farmers → View → Delete farmer → Confirm deletion**. The ID stays reserved. A new farmer can use the mobile number once deletion completes. Inactive profiles still reserve their numbers. Financial history stays in the ledger. |
| Add an operator | As administrator, use **Staff** to register the operator's name, email and password. Operators can register farmers, check attendance and record milk and payments. Administrators manage rate charts, farmer status and ledger adjustments. |
| Change centre or receipt defaults | Open **Settings** as administrator. **Audit log** shows recorded administrative and financial activity. |

### Read the Offline queue

Open **Offline queue** and check the two indicators. The count shows deliveries waiting on this browser for the signed-in account.

- **Internet offline, centre connected** means the public internet check failed. DairyFlow can still save directly to the centre. A zero count is normal after confirmation.
- **Centre server offline** means you should keep the tab and its storage intact. New collections stay on the device. Balances and attendance update after confirmation.
- **Pending sync** means the original delivery will be retried automatically when the centre becomes reachable. Keep the application open or return to the same browser and account. Use **Synchronize** to retry pending records when connected.
- **Review** means the server rejected the entry. Check its details before retrying. If the browser reports storage is unavailable, keep the form open and restore storage access before entering more milk.

A network change without a browser notification can take about 14 seconds to appear in a visible tab. After a centre reset, reload and sign in to each account used on that browser so it can discard deliveries for the cleared farmer records.
