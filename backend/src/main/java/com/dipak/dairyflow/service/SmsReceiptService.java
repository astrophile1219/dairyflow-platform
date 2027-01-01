package com.dipak.dairyflow.service;

import java.util.List;
import java.util.Map;

import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import com.dipak.dairyflow.integration.AndroidSmsGateway;
import com.dipak.dairyflow.repository.SmsHistoryRepository;
import com.dipak.dairyflow.util.SmsRetryPolicy;

@Service
public class SmsReceiptService {
    private final JdbcTemplate db;
    private final SmsRoutingService routes;
    private final boolean demo;
    private final TransactionTemplate tx;

    public SmsReceiptService(JdbcTemplate db, SmsRoutingService routes, Environment env, TransactionTemplate tx) {
        this.tx = tx;
        this.db = db;
        this.routes = routes;
        this.demo = env.matchesProfiles("demo & !prod");
    }

    boolean available() {
        return demo || routes.current(false) != null;
    }

    String mode() {
        if (routes.setupOnly())
            return "setup";
        var gateway = routes.current(false);
        return demo ? "demo" : gateway == null ? "disabled" : gateway.cloud() ? "cloud" : "android";
    }

    Integer sim() {
        var gateway = routes.current(false);
        return gateway == null ? null : gateway.sim();
    }

    void suppressForFarmer(long farmerId, String reason) {
        List<Long> ids = db.queryForList("""
                SELECT n.entry_id FROM dairy_notice n JOIN dairy_entry e ON e.id=n.entry_id
                WHERE e.farmer_id=? AND n.status IN ('Queued','Retrying','Failed') FOR UPDATE OF n
                """, Long.class, farmerId);
        for (long id : ids) {
            db.update("UPDATE dairy_notice SET status='Suppressed',failure_reason=? WHERE entry_id=?", reason, id);
            SmsHistoryRepository.record(db, id);
        }
    }

    String route() {
        var gateway = routes.current(false);
        return gateway == null ? "local" : gateway.route();
    }

    // Both actions use the same locked selection. A repeated click sees a queued or
    // claimed row and cannot create another job or reset its cumulative attempt
    // count.
    @Transactional
    public int retry(Long id) {
        var gateway = routes.current(true);
        if (!demo && gateway == null)
            throw conflict();
        List<Long> ids = db.queryForList("""
                SELECT entry_id FROM dairy_notice
                WHERE (? IS NULL OR entry_id=?) AND status IN ('Failed','Retrying')
                  AND android_sim <=> ? AND live_sms=? AND sms_route=? AND channel='SMS'
                  AND (status='Failed' OR provider_reference IS NULL OR submission_id IS NOT NULL)
                ORDER BY entry_id FOR UPDATE
                """, Long.class, id, id, demo ? null : gateway.sim(), !demo, demo ? "local" : gateway.route());
        if (id != null && ids.isEmpty())
            throw conflict();
        for (long entry : ids) {
            db.update("""
                    UPDATE dairy_notice SET submission_id=IF(status='Failed' AND provider_reference IS NOT NULL
                        AND submission_id IS NULL, UUID(), submission_id),
                        status='Queued',next_attempt_at=NOW(6),failure_reason=NULL,auto_retry=TRUE
                    WHERE entry_id=?
                    """, entry);
            SmsHistoryRepository.record(db, entry);
        }
        return ids.size();
    }

    private ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "Check receipt status and the original SMS route.");
    }

    @Transactional
    public void resolve(long id) {
        if (db.update("""
                UPDATE dairy_notice SET status='Resolved',failure_reason='Manually resolved',auto_retry=FALSE
                WHERE entry_id=? AND channel='SMS' AND status IN ('Failed','Retrying','Unknown')
                """, id) != 1)
            throw conflict();
        SmsHistoryRepository.record(db, id);
    }

    public List<Map<String, Object>> history(long id, long before) {
        return db.queryForList("""
                SELECT id,attempt,status,gateway,sim,detail,CAST(UNIX_TIMESTAMP(recorded_at)*1000 AS SIGNED) AS epoch_ms
                FROM dairy_sms_event WHERE entry_id=? AND id<? ORDER BY id DESC LIMIT 50
                """, id, before);
    }

    public void track() {
        var gateway = routes.current(false);
        if (gateway == null)
            return;
        List<Long> ids = db.queryForList("""
                SELECT entry_id FROM dairy_notice WHERE live_sms=TRUE AND android_sim=? AND sms_route=?
                 AND status IN ('Accepted','Sent','Unknown') AND check_after<=NOW(6)
                 AND (status<>'Sent' OR processed_at>NOW(6)-INTERVAL 7 DAY)
                 ORDER BY check_after LIMIT 10
                """, Long.class, gateway.sim(), gateway.route());
        for (long id : ids) {
            if (db.update("""
                    UPDATE dairy_notice SET check_after=TIMESTAMPADD(MINUTE,CASE
                        WHEN processed_at<NOW(6)-INTERVAL 1 DAY THEN 1440
                        WHEN processed_at<NOW(6)-INTERVAL 10 MINUTE THEN 15 ELSE 1 END,NOW(6))
                    WHERE entry_id=? AND check_after<=NOW(6) AND status IN ('Accepted','Sent','Unknown')
                    """, id) == 1 && "Android gateway unreachable".equals(check(id, true, gateway)))
                break;
        }
    }

    public String check(long entryId, boolean admin) {
        var gateway = routes.current(false);
        if (gateway == null)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Receipt delivery is not configured");
        return check(entryId, admin, gateway);
    }

    // Status checks only read the provider. They cannot submit or requeue messages.
    private String check(long entryId, boolean admin, AndroidSmsGateway gateway) {
        var today = java.time.LocalDate.now(DairyService.CENTER_ZONE);
        var keys = db.queryForList(
                """
                        SELECT COALESCE(n.submission_id,e.request_key) AS request_key,n.status,n.attempts FROM dairy_notice n JOIN dairy_entry e ON e.id=n.entry_id
                        WHERE n.entry_id=? AND n.android_sim=? AND n.sms_route=? AND n.live_sms=TRUE
                          AND n.status IN ('Unknown','Accepted','Sent')
                          AND e.kind='Collection' AND (? OR (e.occurred_at>=? AND e.occurred_at<?))
                        """,
                entryId, gateway.sim(), gateway.route(), admin, today, today.plusDays(1));
        if (keys.isEmpty())
            return "Refresh receipts and check the original SMS device and SIM.";
        String key = keys.getFirst().get("request_key").toString();
        String previous = keys.getFirst().get("status").toString();
        var result = gateway.lookup(key);
        String status = switch (result.outcome()) {
            case ACCEPTED -> "Sent".equals(previous) ? "Sent" : "Accepted";
            case SENT -> "Sent";
            case DELIVERED -> "Delivered";
            case REJECTED -> "Failed";
            default -> null;
        };
        if (status == null)
            return switch (result.outcome()) {
                case UNAUTHORIZED -> "SMSGate login rejected. Check credentials.";
                case MISSING -> "Receipt ID not found on this gateway. Check SMS history.";
                case OFFLINE -> "Android gateway unreachable";
                default -> "Unable to confirm delivery. Check SMS history.";
            };
        if (!previous.equals(status)) {
            boolean failed = "Failed".equals(status);
            int attempts = ((Number) keys.getFirst().get("attempts")).intValue();
            tx.executeWithoutResult(t -> {
                int changed = db.update("""
                        UPDATE dairy_notice SET status=?,provider_reference=?,failure_reason=?,
                            submission_id=IF(?,UUID(),submission_id),processed_at=NOW(6),
                            next_attempt_at=TIMESTAMPADD(SECOND,?,NOW(6))
                        WHERE entry_id=? AND status=? AND android_sim=? AND sms_route=? AND live_sms=TRUE
                            AND attempts=?
                        """, status, key, failed ? "SMSGate reported failure" : null, failed,
                        SmsRetryPolicy.delaySeconds(Math.max(0, attempts - 1)), entryId, previous, gateway.sim(),
                        gateway.route(), attempts);
                if (changed == 1)
                    SmsHistoryRepository.record(db, entryId);
            });
        }
        return "SMSGate confirmed status: " + status;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void enqueue(long id, String requestedChannel, String message,
            Map<String, Object> farmer) {
        var gateway = routes.current(true);
        String to = (String) farmer.get("mobile");
        String reason = null;
        if (to == null || !to.matches("[0-9]{10}"))
            reason = "Check farmer mobile";
        else if (!demo && gateway == null)
            reason = "Receipt delivery is not configured";

        db.update("""
                INSERT INTO dairy_notice(entry_id,channel,requested_channel,language,message,status,
                                         android_sim,recipient_mobile,live_sms,failure_reason,sms_route,auto_retry)
                VALUES(?,'SMS',?,?,?,?,?,?,?,?,?,?)
                """, id, requestedChannel, farmer.get("language"), message, reason == null ? "Queued" : "Suppressed",
                gateway == null ? null : gateway.sim(), to, !demo && reason == null, reason,
                gateway == null ? "local" : gateway.route(), reason == null);
        SmsHistoryRepository.record(db, id);
    }
}
