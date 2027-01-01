package com.dipak.dairyflow.scheduler;

import com.dipak.dairyflow.integration.AndroidSmsGateway;
import com.dipak.dairyflow.repository.SmsHistoryRepository;
import com.dipak.dairyflow.service.SmsRoutingService;
import com.dipak.dairyflow.util.SmsRetryPolicy;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
@Profile("!demo")
@EnableScheduling
class LiveSmsWorker {
    private final JdbcTemplate db;
    private final TransactionTemplate transactions;
    private final SmsRoutingService routes;

    LiveSmsWorker(JdbcTemplate db, TransactionTemplate transactions, SmsRoutingService routes) {
        this.db = db;
        this.transactions = transactions;
        this.routes = routes;
    }

    private record Job(long id, String key, int attempts, String to, String body, boolean eligible) {}

    @Scheduled(fixedDelay = 5000)
    public void dispatch() {
        var gateway = routes.current(false);
        if (gateway == null) return;
        // A crash after submission cannot safely be distinguished from a lost response.
        transactions.executeWithoutResult(tx -> {
            var expired = db.queryForList("""
                SELECT entry_id FROM dairy_notice WHERE live_sms AND android_sim IS NOT NULL
                    AND status='Sending' AND next_attempt_at<NOW(6) LIMIT 100 FOR UPDATE SKIP LOCKED
                """, Long.class);
            for (long id : expired) {
                db.update("""
                    UPDATE dairy_notice SET status='Unknown',processed_at=NOW(6),check_after=NOW(6),
                        failure_reason='Interrupted submission. Check gateway history.' WHERE entry_id=?
                    """, id);
                SmsHistoryRepository.record(db, id);
            }
        });
        for (int i = 0; i < 50; i++) {
            Job job = transactions.execute(tx -> claim(gateway));
            if (job == null) break;
            if (!job.eligible()) continue;

            // The claim commits before contacting the provider. No ledger lock spans the network call.
            var result = submit(gateway, job);
            transactions.executeWithoutResult(tx -> finish(job, result));
            if (result.outcome() == AndroidSmsGateway.Outcome.OFFLINE
                    || result.outcome() == AndroidSmsGateway.Outcome.UNAUTHORIZED) break;
        }
    }

    private AndroidSmsGateway.Result submit(AndroidSmsGateway gateway, Job job) {
        try {
            return gateway.send(job.key(), job.to(), job.body());
        } catch (RuntimeException uncertain) {
            return new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.UNKNOWN, null);
        }
    }

    private void finish(Job job, AndroidSmsGateway.Result result) {
        String status = switch (result.outcome()) {
            case ACCEPTED -> "Accepted";
            case SENT -> "Sent";
            case DELIVERED -> "Delivered";
            case OFFLINE -> "Retrying";
            case REJECTED, UNAUTHORIZED -> "Failed";
            default -> "Unknown";
        };
        String reason = switch (result.outcome()) {
            case ACCEPTED, SENT, DELIVERED -> null;
            case OFFLINE -> "Gateway temporarily unavailable";
            case UNAUTHORIZED -> "SMSGate login rejected. Check credentials.";
            case REJECTED -> "SMSGate rejected SMS";
            default -> "Check SMSGate history before resending";
        };
        // A terminal provider failure consumes its ID. No new ID on network uncertainty.
        boolean consumed = result.outcome() == AndroidSmsGateway.Outcome.REJECTED && result.reference() != null;
        int changed = db.update("""
            UPDATE dairy_notice SET status=?,provider_reference=?,failure_reason=?,processed_at=NOW(6),
                submission_id=IF(?,UUID(),submission_id),check_after=TIMESTAMPADD(SECOND,30,NOW(6)),
                next_attempt_at=TIMESTAMPADD(SECOND,?,NOW(6))
            WHERE entry_id=? AND status='Sending' AND attempts=?
            """, status, result.reference(), reason, consumed, SmsRetryPolicy.delaySeconds(job.attempts()), job.id(), job.attempts()+1);
        if (changed == 1) SmsHistoryRepository.record(db, job.id());
    }

    private Job claim(AndroidSmsGateway gateway) {
        var jobs = db.query("""
            SELECT n.entry_id,COALESCE(n.submission_id,e.request_key),n.attempts,n.recipient_mobile,n.message,
                (f.deleted_at IS NULL
                AND f.mobile=n.recipient_mobile AND u.enabled
                AND NOT EXISTS (SELECT 1 FROM dairy_entry r WHERE r.reverses_id=e.id)) AS eligible
            FROM dairy_notice n JOIN dairy_entry e ON e.id=n.entry_id
            JOIN dairy_farmer f ON f.id=e.farmer_id
            LEFT JOIN tbl_users u ON u.email=e.operator_email
            WHERE n.live_sms=TRUE AND n.android_sim=? AND n.sms_route=? AND n.channel='SMS'
                AND (n.status IN ('Queued','Retrying') OR (n.status='Failed' AND n.auto_retry))
                AND n.next_attempt_at<=NOW(6)
            ORDER BY n.next_attempt_at,n.entry_id LIMIT 1 FOR UPDATE OF n SKIP LOCKED
            """, (rs, index) -> new Job(rs.getLong(1), rs.getString(2), rs.getInt(3),
                rs.getString(4), rs.getString(5), rs.getBoolean(6)), gateway.sim(), gateway.route());
        if (jobs.isEmpty()) return null;
        Job job = jobs.getFirst();
        if (job.eligible()) {
            db.update("""
                UPDATE dairy_notice SET status='Sending',provider_reference=NULL,attempts=attempts+1,failure_reason=NULL,
                    next_attempt_at=TIMESTAMPADD(MINUTE,5,NOW(6)) WHERE entry_id=?
                """, job.id());
        } else {
            db.update("""
                UPDATE dairy_notice SET status='Suppressed',failure_reason='SMS eligibility changed' WHERE entry_id=?
                """, job.id());
        }
        SmsHistoryRepository.record(db, job.id());
        return job;
    }
}
