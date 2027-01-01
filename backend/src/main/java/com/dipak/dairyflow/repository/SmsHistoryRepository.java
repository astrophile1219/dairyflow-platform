package com.dipak.dairyflow.repository;

import org.springframework.jdbc.core.JdbcTemplate;

/** Record the outbox state in the transaction that changed it. No phone numbers or message bodies. */
public final class SmsHistoryRepository {
    private SmsHistoryRepository() {}

    public static void record(JdbcTemplate db, long id) {
        db.update("""
            INSERT INTO dairy_sms_event(entry_id,attempt,status,gateway,sim,detail)
            SELECT entry_id, attempts, status,
                CASE WHEN android_sim IS NULL THEN IF(status='Suppressed','None','Demo')
                     WHEN sms_route='local' OR sms_route LIKE 'L-%' THEN 'Local' ELSE 'Cloud' END,
                android_sim, failure_reason
            FROM dairy_notice WHERE entry_id=? AND channel='SMS'
            """, id);
    }
}
