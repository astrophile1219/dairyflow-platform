# DairyFlow operator guide

[Windows setup](local-windows.md) · [Seeded demo](../README.md#setup) · [SMSGate](android-sms.md) · [Shift checklist](deployment/maharashtra.md)

A new centre needs an approved rate chart and an active farmer. In the demo, start at [Record milk](#record-milk). The sample prices are for testing only.

## Prepare the centre

1. Sign in as administrator. Set the centre name in **Settings**, update **My profile** for the receipt signature and add operators in **Staff**. Keep each account private.
2. Open **Rate charts**, choose **Cow** or **Buffalo**, then **New chart version**. Check the effective time in India. An existing draft takes priority in the editor. One chart covers both shifts.
3. Enter rupees per litre by FAT row and SNF column. Add readings or paste a rectangular table from Excel under **CSV**. CSV and TSV uploads also accept rows like `3.5,8.5,38.00`. For sparse charts above 10,000 grid positions use three-column CSV. The import limit is 5,000 priced pairs and 100,000 characters.

   ```csv
   FAT / SNF,8.4,8.5,8.6
   3.5,37.58,38,38.42
   4.0,41.33,41.75,42.17
   ```

4. Inspect **Matrix**. Blank cells have no price. **Apply %** adjusts all filled cells and rounds to paise. **Undo** reverts the last adjustment before another edit. **Save draft** keeps unpublished changes.
5. Select **Publish version**, review the **entire** chart and choose **Confirm publish**. Repeat for the other milk type. The latest applicable version at delivery time wins, with publication order breaking ties. Older formulas can still apply until replaced. Saved entries keep their original rate.

## Register a farmer

Either role can open **Farmers → Add farmer**. Enter a name, village, unique ten-digit mobile number without a country code, and a unique ID. Use 1–24 English letters, digits, hyphens or underscores, starting with a letter or digit. Leading zeros matter. Choose **Cow**, **Buffalo** or **Both**, receipt language and **Active**, then save.

An administrator can edit a profile or suspend deliveries by setting **Inactive**. Inactive profiles retain their numbers. Before deletion, sync every device and settle the balance. **Farmers → View → Delete farmer** preserves history and reserves the ID. The mobile number becomes available again.

## Record milk

1. Choose **Record milk**. Enter the exact farmer ID, then confirm the milk type, morning or evening shift, and collection date and time.
2. Enter the measured FAT, SNF and quantity in litres. Check **Approved readings** if a price is missing. Ask an administrator to verify the effective chart. Always record the actual readings.
3. Check **Rate / L** and the amount. For example, 10 L at ₹38/L adds ₹380 to the farmer’s account. If a repeat warning appears, check the collection log and offline queue before confirming another distinct delivery.
4. Select **Save collection** once, or **Save & print** while online. Cancelling the print dialog leaves the saved entry intact. Reopen receipts from the log to reprint without posting another credit.
5. Check the balance. A configured [SMS gateway](android-sms.md) automatically queues a receipt after a successful save or sync. For delivery failures, use **Receipts → History**. Never repeat a collection to resend a text.

## Check attendance and history

- **Overview** shows today or the last 7 or 30 days. Current balances and active headcount always reflect current records. **Morning** and **Evening** each have **Pending** and **Collected** lists.
- Each registered milk type counts once per eligible farmer per shift. A farmer supplying only cow milk when registered for both is partially complete. Duplicate deliveries never increase attendance. Reversals remove the contribution unless another valid delivery remains. Inactive days are excluded and today stays open until midnight in India.
- **Collections → Collection log** starts with all entries. Search by farmer ID, name or receipt number. Filter by date range, milk type and shift, then sort or page through results. Date ranges include both endpoints. Totals cover all matching pages and exclude reversed entries. Excel exports cover all history for administrators and today for operators, independently of the filters.
- **Farmers → View** shows collection history, attendance, payments, corrections and balances. FAT and SNF averages are weighted by litres. See [statement exports](#export-a-farmer-statement).
- In **Reports**, filter by period, farmer, receipt number, shift or milk type. Switch between litres and amount, then select **Daily procurement**, **By farmer** or **Individual entries**. **Export CSV** downloads matching unreversed deliveries. Administrators can review changes in **Audit log**.

## Record a payment

Use **Payments → Record payment** after paying the farmer by cash or another method. Choose the farmer, enter the amount and payment reference, review the closing balance and select **Confirm entry** once. A ₹150 payment against ₹380 leaves ₹230. The app rejects overpayment. Payments apply to the farmer’s account across deliveries.

Administrators can use **Ledger → Ledger adjustment** to enter an opening balance before the first transaction, or post a reversal with a reason before correcting an error. Reversed items remain in history. Administrators see the full payments log and operators see their own payments for today.

### Print cash payment receipts

1. Sync pending collections first. As an administrator or operator, open **Payments → Payment receipts** or **Farmers → Payment receipts**. For one farmer, **Farmers → View → Payment receipt** preselects that profile and its preferred language.
2. Choose a farmer or **All farmers**, English, Marathi or Kannada, and both dates. The range includes the start and end dates. All farmers includes inactive profiles and accounts with no deliveries in the period. It uses the full directory, independent of the current search or page.
3. Select **Preview receipts**. Use the arrows to inspect individual pages. **Refresh** reloads saved transactions. If the ledger changes while you prepare a batch, refresh before handing out cash.
4. Choose **Print** for one print job or **Download PDF** for a single file. Use A4 landscape and single-sided printing to keep farmers on separate sheets. Each new farmer starts on a fresh page. Long periods repeat the farmer details and show the settlement once on the final page.
5. Check the amount before paying. Use **Record payment** once when you actually pay the farmer. Printing, downloading and reprinting never post a payment or send an SMS.

The account number is the farmer ID. The receipt lists every date, including days without deliveries. Multiple deliveries in a shift are combined. The FAT, SNF and price are weighted by litres. Earnings use the original saved amounts. Net payable is the opening balance plus gross earnings and other credits, less posted payments (including amounts already advanced) and deductions. A negative result is shown as an advance carried forward with zero payable. In-period reversals cancel their originals. Corrections to older entries affect the current period. The amount reflects the selected end date, so a later payment will appear only when the end date includes it.

## Export a farmer statement

1. Open **Farmers**, search by name or ID and click **View**. Check the name and ID, then choose **Export report**. Both Administrators and Operators can export.
2. Leave both dates blank for all recorded history. Set **From Date**, **To Date** or both for an inclusive period in centre time. The report is independent of filters and pages in the collection log.
3. Select **Export Excel** for a workbook with Summary, Collections, Payments and Adjustments sheets, or **Export PDF** for a printable statement. Save these files privately because they include contact and payment information.

The report uses the current profile, including a previously saved address if available. Confirmed collections show their original rates. A reversed entry remains visible but no longer contributes to collection or payment totals as of the end date. The opening balance carries earlier transactions forward. Net adjustments include opening entries, corrections and reversals of transactions from earlier periods. The closing balance equals opening balance plus milk earnings and net adjustments minus payments. Synchronize offline collections before exporting to include them.

## Offline queue

Sign in and load the relevant farmer and chart before disconnecting. Keep the browser data intact and use the same browser, account and centre. Only confirmed collections update balances and attendance. Registrations and payments require a connection.

Open **Offline queue** and check the two indicators. The count shows deliveries waiting on this browser for the signed-in account.

- **Internet offline, centre connected** means the public internet check failed. DairyFlow can still save directly to the centre. A zero count is normal after confirmation.
- **Centre server offline** means you should keep the tab and its storage intact. New collections stay on the device. Balances and attendance update after confirmation.
- **Pending sync** means the original delivery will be retried automatically when the centre becomes reachable. Keep the application open or return to the same browser and account. Use **Synchronize** to retry pending records when connected.
- **Review** means the server rejected the entry. Check its details before retrying. If the browser reports storage is unavailable, keep the form open and restore storage access before entering more milk.

A network change without a browser notification can take about 14 seconds to appear in a visible tab. After a centre reset, reload and sign in to each account used on that browser so it can discard deliveries for the cleared farmer records.
