package com.dipak.dairyflow.service;

import com.dipak.dairyflow.dto.request.AdjustmentRequest;
import com.dipak.dairyflow.repository.AuditRepository;
import com.dipak.dairyflow.repository.LedgerRepository;
import com.dipak.dairyflow.repository.SmsHistoryRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Objects;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LedgerAdjustmentService {
    private final LedgerRepository ledger;
    private final JdbcTemplate db;
    private final AuditRepository audit;

    public LedgerAdjustmentService(LedgerRepository ledger, JdbcTemplate db, AuditRepository audit) {
        this.ledger = ledger;
        this.db = db;
        this.audit = audit;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public long post(AdjustmentRequest a, String actor) {
        var farmer = ledger.lockFarmer(a.farmerId());
        var original = ledger.existing(a.key());
        if (!original.isEmpty()) {
            var row = original.getFirst();
            boolean same = a.kind().equals(row.get("kind")) && actor.equals(row.get("operator_email"))
                && a.farmerId() == ((Number) row.get("farmer_id")).longValue()
                && a.reason().equals(row.get("note")) && Objects.equals(a.reversesId(), row.get("reverses_id"))
                && (a.amount() == null || a.amount().compareTo((BigDecimal) row.get("amount")) == 0);
            return DairyService.replay(row, same);
        }
        BigDecimal amount = a.amount();
        if ("Reversal".equals(a.kind())) {
            if (a.reversesId() == null || amount != null) {
                throw DairyService.conflict("Select the original transaction to reverse");
            }
            var amounts = db.queryForList("""
                SELECT amount FROM dairy_entry WHERE id=? AND farmer_id=? AND kind<>'Reversal'
                AND NOT EXISTS (SELECT 1 FROM dairy_entry WHERE reverses_id=?)
                """, BigDecimal.class, a.reversesId(), a.farmerId(), a.reversesId());
            if (amounts.isEmpty()) {
                throw DairyService.conflict("Original transaction is unavailable or already reversed");
            }
            amount = amounts.getFirst().negate();
        } else if (amount == null || amount.signum() == 0 || a.reversesId() != null) {
            throw DairyService.conflict("Enter a non-zero amount for this adjustment");
        }
        if ("Opening".equals(a.kind()) && (amount.signum() < 0 ||
            db.queryForObject("SELECT COUNT(*) FROM dairy_entry WHERE farmer_id=?", Integer.class, a.farmerId()) > 0)) {
            throw DairyService.conflict("An opening balance must be the first entry and must be positive");
        }
        BigDecimal after = ledger.balance(a.farmerId()).add(amount);
        db.update("""
            INSERT INTO dairy_entry(request_key,farmer_id,kind,occurred_at,amount,balance_after,
                operator_email,note,farmer_name,reverses_id) VALUES(?,?,?,?,?,?,?,?,?,?)
            """, a.key().toString(), a.farmerId(), a.kind(), LocalDateTime.now(DairyService.CENTER_ZONE),
            amount, after, actor, a.reason(), farmer.get("name"), a.reversesId());
        long id = ledger.lastId();
        if (a.reversesId() != null) {
            int changed = db.update("""
                UPDATE dairy_notice SET status='Suppressed',failure_reason='Collection reversed'
                WHERE entry_id=? AND status IN ('Queued','Retrying','Failed')
                """, a.reversesId());
            if (changed == 1) SmsHistoryRepository.record(db, a.reversesId());
        }
        audit.record(actor, a.kind(), id);
        return id;
    }
}
