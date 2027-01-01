package com.dipak.dairyflow.scheduler;

import com.dipak.dairyflow.integration.ReceiptProvider;
import com.dipak.dairyflow.repository.SmsHistoryRepository;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@EnableScheduling
@Profile("demo & !prod")
public class DemoReceiptWorker {
    private final JdbcTemplate db;
    private final ReceiptProvider provider;

    public DemoReceiptWorker(JdbcTemplate db, ReceiptProvider provider) {
        this.db = db;
        this.provider = provider;
    }

    @Scheduled(fixedDelay = 5000)
    @Transactional
    public void dispatch() {
        var batch = db.queryForList("""
            SELECT entry_id,channel,message,attempts FROM dairy_notice
            WHERE live_sms=FALSE AND (status IN ('Queued','Retrying') OR (status='Failed' AND auto_retry))
                AND next_attempt_at<=NOW(6)
            ORDER BY entry_id LIMIT 50 FOR UPDATE SKIP LOCKED
            """);
        for (var job : batch) {
            long id = ((Number) job.get("entry_id")).longValue();
            try {
                String reference = provider.dispatch(id, (String) job.get("channel"), (String) job.get("message"));
                db.update("""
                    UPDATE dairy_notice SET status='Simulated',attempts=attempts+1,
                        processed_at=NOW(6),provider_reference=?,failure_reason=NULL
                    WHERE entry_id=?
                    """, reference, id);
            } catch (IllegalStateException ex) {
                int attempt = ((Number) job.get("attempts")).intValue() + 1;
                db.update("""
                    UPDATE dairy_notice SET status=?,attempts=?,failure_reason=?,
                        next_attempt_at=TIMESTAMPADD(SECOND,?,NOW(6)) WHERE entry_id=?
                    """, attempt >= 3 ? "Failed" : "Retrying", attempt, ex.getMessage(), 5 << Math.min(3, attempt - 1), id);
            }
            SmsHistoryRepository.record(db, id);
        }
    }
}
