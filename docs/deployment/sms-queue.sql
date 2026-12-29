-- Read-only MySQL check for DairyFlow V22 through V24. Use the same DB time zone as the API.
-- Counts only. Do not infer carrier delivery from an empty queue.
SELECT COUNT(CASE WHEN status IN ('Queued','Retrying') THEN 1 END) AS waiting,
       COUNT(CASE WHEN status IN ('Queued','Retrying')
                   AND queued_at <= NOW(6) - INTERVAL 10 MINUTE THEN 1 END) AS waiting_10min,
       COUNT(CASE WHEN status = 'Sending' AND next_attempt_at < NOW(6) THEN 1 END) AS expired_claims,
       COUNT(CASE WHEN status = 'Unknown' THEN 1 END) AS unresolved_unknown,
       COUNT(CASE WHEN status = 'Failed' THEN 1 END) AS failed_all_time
  FROM dairy_notice
 WHERE live_sms = TRUE AND android_sim IS NOT NULL AND channel = 'SMS'
   AND status IN ('Queued','Retrying','Sending','Unknown','Failed');
