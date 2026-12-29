package com.dipak.authapp.dairy.history;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class WorkspaceRepository {
    private final JdbcTemplate db;

    public WorkspaceRepository(JdbcTemplate db) {
        this.db = db;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> read(boolean admin, String actor, LocalDate today, boolean dispatchAvailable,
                                    Map<String, Object> settings) {
        String scope = admin ? "" : """
             WHERE (e.kind='Collection' OR (e.kind='Payment' AND e.operator_email=?))
               AND e.occurred_at>=? AND e.occurred_at<?
            """;
        Object[] params = admin ? new Object[0] : new Object[] {actor, today, today.plusDays(1)};
        return Map.of(
            "dispatchAvailable", dispatchAvailable,
            "settings", settings,
            "pauses", db.queryForList("""
                SELECT farmer_id, CAST(start_day AS CHAR) AS start_day, CAST(end_day AS CHAR) AS end_day
                FROM dairy_farmer_pause WHERE end_day IS NULL OR end_day>?
                """, today.minusDays(29)),
            "types", db.queryForList("""
                SELECT farmer_id, CAST(until_day AS CHAR) AS until_day, milk_type
                FROM dairy_farmer_type_history WHERE until_day>? ORDER BY until_day
                """, today.minusDays(29)),
            "attendance", admin ? List.of() : db.queryForList("""
                SELECT DISTINCT farmer_id, CAST(DATE(occurred_at) AS CHAR) AS occurred_at, shift_name, milk_type
                FROM dairy_entry e WHERE kind='Collection' AND occurred_at>=? AND occurred_at<?
                  AND NOT EXISTS (SELECT 1 FROM dairy_entry rev WHERE rev.reverses_id=e.id)
                """, today.minusDays(29), today.plusDays(1)),
            "intake", db.queryForList("""
                SELECT CAST(DATE(e.occurred_at) AS CHAR) AS day, e.milk_type, e.shift_name,
                       SUM(e.litres) AS litres, COUNT(*) AS deliveries, SUM(e.amount) AS amount,
                       SUM(e.fat*e.litres)/SUM(e.litres) AS fat, SUM(e.snf*e.litres)/SUM(e.litres) AS snf
                FROM dairy_entry e WHERE e.kind='Collection' AND e.occurred_at>=? AND e.occurred_at<?
                  AND NOT EXISTS (SELECT 1 FROM dairy_entry rev WHERE rev.reverses_id=e.id)
                GROUP BY day,e.milk_type,e.shift_name
                """, today.minusDays(29), today.plusDays(1)),
            "farmers", db.queryForList("""
                SELECT f.id, f.farmer_code, f.name, f.mobile, f.address, f.village, f.milk_type, f.language, f.active, f.receipt_consent,
                    CAST(f.registered_on AS CHAR) AS registered_on, COALESCE((SELECT SUM(e.amount) FROM dairy_entry e
                    WHERE e.farmer_id=f.id),0) AS balance
                FROM dairy_farmer f WHERE f.deleted_at IS NULL ORDER BY f.name
                """),
            "rates", db.queryForList("""
                SELECT c.id, c.milk_type, c.shift_name, c.effective_at, r.fat, r.snf, r.price,
                    r.fat_step, r.snf_step
                FROM dairy_chart c JOIN dairy_rate r ON r.chart_id=c.id
                ORDER BY c.effective_at DESC, c.id DESC, r.fat, r.snf
                """),
            // Operators normally see only today's ledger. Include older unresolved
            // receipts separately without exposing historical financial entries.
            "earlierIssues", admin ? List.of() : db.queryForList("""
                SELECT e.id, e.farmer_id, f.farmer_code, e.farmer_name AS name, e.kind, e.occurred_at,
                    e.milk_type,e.shift_name,n.channel,n.status,n.attempts,n.failure_reason,n.android_sim,
                    n.sms_route,n.live_sms,n.auto_retry,(n.status='Failed' OR n.provider_reference IS NULL OR n.submission_id IS NOT NULL) AS can_retry,n.provider_reference
                FROM dairy_notice n JOIN dairy_entry e ON n.entry_id=e.id JOIN dairy_farmer f ON f.id=e.farmer_id
                WHERE e.occurred_at<? AND n.status IN ('Failed','Retrying','Unknown')
                ORDER BY e.occurred_at DESC
                """, today),
            "entries", db.queryForList("""
                SELECT e.id, e.request_key, e.farmer_id, f.farmer_code, e.kind, e.occurred_at,
                    e.milk_type, e.shift_name, e.litres, e.weight_kg, e.fat, e.snf, e.chart_id, e.price, e.amount,
                    e.balance_after, e.operator_email, e.note, e.reverses_id, e.farmer_name, e.farmer_name AS name, n.status, n.channel, n.message, n.attempts,
                    n.failure_reason, n.sms_route, n.live_sms, n.auto_retry, (n.status='Failed' OR n.provider_reference IS NULL OR n.submission_id IS NOT NULL) AS can_retry, n.queued_at, n.processed_at, n.provider_reference, n.android_sim,
                    (SELECT rev.id FROM dairy_entry rev WHERE rev.reverses_id=e.id) AS reversed_by
                FROM dairy_entry e JOIN dairy_farmer f ON f.id=e.farmer_id
                LEFT JOIN dairy_notice n ON n.entry_id=e.id
                """ + scope + " ORDER BY e.occurred_at DESC, e.id DESC", params)
        );
    }
}
