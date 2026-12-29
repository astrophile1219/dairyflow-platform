-- Read-only checks for a quiesced, migrated DairyFlow centre (V22 through V24).
-- Compare results in a private terminal. Do not publish farmer balances.
SELECT COUNT(*) AS migrations, MAX(CAST(version AS UNSIGNED)) AS latest_version,
       SUM(success=0) AS failed FROM flyway_schema_history WHERE version IS NOT NULL;
SELECT (SELECT COUNT(*) FROM tbl_users) AS staff,
       (SELECT COUNT(*) FROM dairy_farmer) AS farmers,
       (SELECT COUNT(*) FROM dairy_farmer WHERE receipt_consent) AS consented,
       (SELECT COUNT(*) FROM dairy_chart) AS charts,
       (SELECT COUNT(*) FROM dairy_rate) AS prices,
       (SELECT COUNT(*) FROM dairy_settings) AS settings,
       (SELECT COUNT(*) FROM dairy_audit) AS audits;
SELECT kind, COUNT(*) AS entries, COALESCE(SUM(litres),0) AS litres,
       SUM(amount) AS signed_amount FROM dairy_entry GROUP BY kind ORDER BY kind;
SELECT f.id, COALESCE(SUM(e.amount),0) AS balance
  FROM dairy_farmer f LEFT JOIN dairy_entry e ON e.farmer_id=f.id
  GROUP BY f.id ORDER BY f.id;
SELECT COUNT(*) AS invalid_balances FROM (
    SELECT balance_after, SUM(amount) OVER (PARTITION BY farmer_id ORDER BY id) AS computed
    FROM dairy_entry
) b WHERE balance_after <> computed;
SELECT COUNT(*) AS missing_collection_receipts
  FROM dairy_entry e LEFT JOIN dairy_notice n ON n.entry_id=e.id
  WHERE e.kind='Collection' AND n.entry_id IS NULL;
SELECT live_sms, status, COUNT(*) AS notices, SUM(attempts) AS attempts
  FROM dairy_notice GROUP BY live_sms,status ORDER BY live_sms,status;
