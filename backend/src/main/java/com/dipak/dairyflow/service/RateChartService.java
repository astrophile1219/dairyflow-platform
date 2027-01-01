package com.dipak.dairyflow.service;

import java.time.LocalDateTime;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.dipak.dairyflow.dto.request.PricingRequest;
import com.dipak.dairyflow.dto.request.RateChartRequest;
import com.dipak.dairyflow.dto.request.RateFormulaRequest;
import com.dipak.dairyflow.dto.request.RateRequest;
import com.dipak.dairyflow.repository.AuditRepository;
import com.dipak.dairyflow.repository.LedgerRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class RateChartService {
    private final JdbcTemplate db;
    private final LedgerRepository ledger;
    private final AuditRepository audit;
    private final ChartDraftService drafts;

    @Transactional
    public long publish(RateChartRequest c, String actor, Long draftRevision) {
        if (draftRevision != null) {
            drafts.consume(c.milkType(), draftRevision);
        }
        long id = newChart(c.milkType(), c.effectiveAt(), actor);
        for (RateRequest r : c.rates()) {
            db.update("INSERT INTO dairy_rate(chart_id,fat,snf,price) VALUES(?,?,?,?)",
                    id, r.fat(), r.snf(), r.price());
        }
        audit.record(actor, "Chart published", id);
        return id;
    }

    private long newChart(String milkType, LocalDateTime effectiveAt, String actor) {
        try {
            db.update("INSERT INTO dairy_chart(milk_type,shift_name,effective_at,approved_by) VALUES(?,?,?,?)",
                    milkType, "Both", effectiveAt.withNano(0), actor);
        } catch (DuplicateKeyException ex) {
            throw DairyService.conflict("A version already starts at this time. Choose another effective time.");
        }
        return ledger.lastId();
    }

    @Transactional
    public void publishPricing(PricingRequest pricing, String actor) {
        for (RateFormulaRequest formula : pricing.formulas()) {
            long id = newChart(formula.milkType(), pricing.effectiveAt(), actor);
            db.update("""
                    INSERT INTO dairy_rate(chart_id,fat,snf,price,fat_step,snf_step) VALUES(?,?,?,?,?,?)
                    """, id, formula.baseFat(), formula.baseSnf(), formula.basePrice(),
                    formula.fatStep(), formula.snfStep());
            audit.record(actor, "Pricing formula published", id);
        }
    }
}
