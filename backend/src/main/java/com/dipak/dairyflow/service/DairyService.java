package com.dipak.dairyflow.service;

import com.dipak.dairyflow.dto.request.CollectionRequest;
import com.dipak.dairyflow.dto.request.PaymentRequest;
import com.dipak.dairyflow.dto.request.RateFormulaRequest;
import com.dipak.dairyflow.repository.AuditRepository;
import com.dipak.dairyflow.repository.LedgerRepository;
import com.dipak.dairyflow.repository.WorkspaceRepository;
import com.dipak.dairyflow.util.MilkPricing;
import com.dipak.dairyflow.util.ReceiptFormatter;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class DairyService {
    public static final ZoneId CENTER_ZONE = ZoneId.of("Asia/Kolkata");

    private final JdbcTemplate db;
    private final LedgerRepository ledger;
    private final AuditRepository audit;
    private final CentreSettingsService settings;
    private final SmsReceiptService receipts;
    private final WorkspaceRepository workspace;

    @Transactional(readOnly = true)
    public Map<String, Object> workspace(boolean admin, String actor) {
        var options = new HashMap<>(settings.read());
        options.put("receiptMode", receipts.mode());
        options.put("smsRoute", receipts.route());
        if (receipts.sim() != null) options.put("androidSim", receipts.sim());
        return workspace.read(admin, actor, LocalDate.now(CENTER_ZONE), receipts.available(), options);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public long collect(CollectionRequest c, String actor) {
        if (c.expectedOperator() != null && !c.expectedOperator().equalsIgnoreCase(actor)) {
            throw conflict("Sign in as the operator who recorded the collection");
        }
        var farmer = ledger.lockFarmer(c.farmerId());
        var existing = ledger.existing(c.key());
        if (!existing.isEmpty()) {
            var e = existing.getFirst();
            boolean matches = actor.equals(e.get("operator_email")) && "Collection".equals(e.get("kind"))
                && c.farmerId() == ((Number)e.get("farmer_id")).longValue()
                && c.chartId() == ((Number)e.get("chart_id")).longValue()
                && c.milkType().equals(e.get("milk_type")) && c.shift().equals(e.get("shift_name"))
                && c.note().equals(e.get("note")) && c.channel().equals(e.get("channel"))
                && c.occurredAt().withNano(0).equals(e.get("occurred_at"))
                && c.litres().compareTo((BigDecimal)e.get("litres")) == 0
                && (c.weightKg() == null ? e.get("weight_kg") == null
                    : e.get("weight_kg") != null && c.weightKg().compareTo((BigDecimal)e.get("weight_kg")) == 0)
                && c.fat().compareTo((BigDecimal)e.get("fat")) == 0
                && c.snf().compareTo((BigDecimal)e.get("snf")) == 0;
            return replay(e, matches);
        }
        if (!Boolean.TRUE.equals(farmer.get("active")) ||
            !(c.milkType().equals(farmer.get("milk_type")) || "Both".equals(farmer.get("milk_type")))) {
            throw conflict("Farmer is inactive or does not supply this milk type");
        }
        if (c.occurredAt().isAfter(LocalDateTime.now(CENTER_ZONE).plusMinutes(1))) {
            throw conflict("Collection time is in the future");
        }
        var prices = db.query("""
            SELECT fat, snf, price, fat_step, snf_step FROM dairy_rate
            WHERE (fat_step IS NOT NULL OR (fat=? AND snf=?)) AND chart_id=? AND chart_id=(
                SELECT id FROM dairy_chart WHERE milk_type=? AND effective_at<=?
                ORDER BY effective_at DESC, id DESC LIMIT 1)
            """, (rs, index) -> rs.getBigDecimal("fat_step") == null ? rs.getBigDecimal("price")
                : MilkPricing.unitPrice(new RateFormulaRequest(c.milkType(), rs.getBigDecimal("fat"), rs.getBigDecimal("snf"),
                    rs.getBigDecimal("price"), rs.getBigDecimal("fat_step"), rs.getBigDecimal("snf_step")),
                    c.fat(), c.snf()),
            c.fat(), c.snf(), c.chartId(), c.milkType(), c.occurredAt().withNano(0));
        if (prices.isEmpty()) {
            throw conflict("No matching approved rate. Review the chart and collection inputs");
        }
        BigDecimal price = prices.getFirst();
        BigDecimal amount = price.multiply(c.litres()).setScale(2, RoundingMode.HALF_UP);
        BigDecimal after = ledger.balance(c.farmerId()).add(amount);
        db.update("""
            INSERT INTO dairy_entry(request_key,farmer_id,kind,occurred_at,milk_type,shift_name,litres,
                fat,snf,chart_id,price,amount,balance_after,operator_email,note,farmer_name,weight_kg)
            VALUES(?,?,'Collection',?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """, c.key().toString(), c.farmerId(), c.occurredAt().withNano(0), c.milkType(), c.shift(),
            c.litres(), c.fat(), c.snf(), c.chartId(), price, amount, after, actor, c.note(),
            farmer.get("name"), c.weightKg());
        long id = ledger.lastId();
        String language = farmer.get("language").toString();
        var centre = settings.read();
        String msg = ReceiptFormatter.render(centre.get("centre_name").toString(), settings.administratorName(),
            c, language, price, amount, after);
        receipts.enqueue(id, c.channel(), msg, farmer);
        audit.record(actor, "Collection saved", id);
        return id;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public long pay(PaymentRequest p, String actor) {
        var farmer = ledger.lockFarmer(p.farmerId());
        var existing = ledger.existing(p.key());
        if (!existing.isEmpty()) {
            var e = existing.getFirst();
            return replay(e, actor.equals(e.get("operator_email")) && "Payment".equals(e.get("kind"))
                && p.farmerId() == ((Number)e.get("farmer_id")).longValue()
                && p.amount().negate().compareTo((BigDecimal)e.get("amount")) == 0
                && p.note().equals(e.get("note")));
        }
        BigDecimal after = ledger.balance(p.farmerId()).subtract(p.amount());
        if (after.signum() < 0) {
            throw conflict("Payment exceeds the outstanding balance");
        }
        db.update("""
            INSERT INTO dairy_entry(request_key,farmer_id,kind,occurred_at,amount,balance_after,operator_email,note,farmer_name)
            VALUES(?,?,'Payment',?,?,?,?,?,?)
            """, p.key().toString(), p.farmerId(), LocalDateTime.now(CENTER_ZONE), p.amount().negate(),
            after, actor, p.note(), farmer.get("name"));
        long id = ledger.lastId();
        audit.record(actor, "Payment posted", id);
        return id;
    }

    static long replay(Map<String, Object> row, boolean matches) {
        if (!matches) {
            throw conflict("This request key already identifies a different transaction");
        }
        return ((Number)row.get("id")).longValue();
    }

    static ResponseStatusException conflict(String reason) {
        return new ResponseStatusException(HttpStatus.CONFLICT, reason);
    }
}
