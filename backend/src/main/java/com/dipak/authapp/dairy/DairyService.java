package com.dipak.authapp.dairy;

import static com.dipak.authapp.dairy.DairyRequests.*;

import com.dipak.authapp.dairy.history.WorkspaceRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class DairyService {
    static final ZoneId CENTER_ZONE = ZoneId.of("Asia/Kolkata");
    private final JdbcTemplate db;
    private final SmsReceipts receipts;
    private final DairyAudit audit;
    private final CentreSettings settings;
    private final ChartDrafts drafts;
    private final WorkspaceRepository workspace;

    public DairyService(JdbcTemplate db, SmsReceipts receipts, DairyAudit audit,
                        CentreSettings settings, ChartDrafts drafts, WorkspaceRepository workspace) {
        this.workspace = workspace;
        this.db = db;
        this.receipts = receipts;
        this.audit = audit;
        this.settings = settings;
        this.drafts = drafts;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> workspace(boolean admin, String actor) {
        var options = new java.util.HashMap<>(settings.read());
        options.put("receiptMode", receipts.mode());
        options.put("smsRoute", receipts.route());
        if (receipts.sim() != null) options.put("androidSim", receipts.sim());
        return workspace.read(admin, actor, LocalDate.now(CENTER_ZONE), receipts.available(), options);
    }

    @Transactional
    public long farmer(Long id, Farmer f) {
        // Older clients saved Indian numbers with their country code.
        if (db.queryForObject("SELECT COUNT(*) FROM dairy_farmer WHERE registered_mobile IN (?, ?, ?) AND id<>?",
                Integer.class, f.mobile(), "91" + f.mobile(), "+91" + f.mobile(), id == null ? 0L : id) > 0) {
            throw conflict("A farmer with this mobile number already exists.");
        }
        if (id == null) {
            String code = f.farmerNumber();
            if (code == null || code.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Farmer ID is required.");
            }
            try {
                db.update("""
                    INSERT INTO dairy_farmer(farmer_code,name,mobile,village,milk_type,language,active,registered_on,receipt_consent,address)
                    VALUES(?,?,?,?,?,?,?,?,?,?)
                    """, code, f.name().strip(), f.mobile(), f.village().strip(), f.milkType(), f.language(),
                    f.active(), LocalDate.now(CENTER_ZONE), Boolean.TRUE.equals(f.receiptConsent()), f.address());
            } catch (DuplicateKeyException duplicate) {
                if (db.queryForObject("SELECT COUNT(*) FROM dairy_farmer WHERE farmer_code=?", Integer.class, code) > 0) {
                    throw conflict("This farmer ID is already in use.");
                }
                throw conflict("A farmer with this mobile number already exists.");
            }
            long created = lastId();
            if (!f.active()) updateEligibility(created, false);
            audit.record(actor(), "Farmer registered", created);
            return created;
        }
        var previous = lockFarmer(id);
        if (!f.milkType().equals(previous.get("milk_type"))) {
            db.update("""
                INSERT INTO dairy_farmer_type_history(farmer_id,until_day,milk_type) VALUES(?,?,?)
                ON DUPLICATE KEY UPDATE milk_type=milk_type
                """, id, LocalDate.now(CENTER_ZONE), previous.get("milk_type"));
        }
        if (Boolean.TRUE.equals(previous.get("active")) != f.active()) updateEligibility(id, f.active());
        db.update("""
            UPDATE dairy_farmer SET name=?,mobile=?,village=?,milk_type=?,language=?,active=?,
                receipt_consent=COALESCE(?,receipt_consent), address=COALESCE(?,address)
            WHERE id=?
            """, f.name().strip(), f.mobile(), f.village().strip(), f.milkType(), f.language(), f.active(), f.receiptConsent(), f.address(), id);
        audit.record(actor(), "Farmer updated", id);
        if (Boolean.FALSE.equals(f.receiptConsent())) {
            receipts.suppressForFarmer(id, "No receipt consent");
        }
        return id;
    }

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public void deleteFarmer(long id) {
        lockFarmer(id);
        if (balance(id).signum() != 0) throw conflict("Settle the farmer balance before deletion.");
        db.update("UPDATE dairy_farmer SET active=FALSE, deleted_at=?, receipt_consent=FALSE WHERE id=?",
            LocalDateTime.now(CENTER_ZONE), id);
        receipts.suppressForFarmer(id, "Farmer deleted");
        audit.record(actor(), "Farmer deleted", id);
    }

    private void updateEligibility(long id, boolean active) {
        LocalDate today = LocalDate.now(CENTER_ZONE);
        if (active) {
            db.update("UPDATE dairy_farmer_pause SET end_day=? WHERE farmer_id=? AND end_day IS NULL", today, id);
        } else {
            db.update("""
                INSERT INTO dairy_farmer_pause(farmer_id,start_day) VALUES(?,?)
                ON DUPLICATE KEY UPDATE end_day=NULL
                """, id, today);
        }
    }

    private String actor() {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? "system" : auth.getName();
    }

    @Transactional
    public long chart(Chart c, String actor, Long draftRevision) {
        if (draftRevision != null) {
            drafts.consume(c.milkType(), draftRevision);
        }
        long id = newChart(c.milkType(), c.effectiveAt(), actor);
        for (Rate r : c.rates()) {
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
            throw conflict("A version already starts at this time. Choose another effective time.");
        }
        return lastId();
    }

    @Transactional
    public void publishPricing(Pricing pricing, String actor) {
        for (Formula formula : pricing.formulas()) {
            long id = newChart(formula.milkType(), pricing.effectiveAt(), actor);
            db.update("""
                INSERT INTO dairy_rate(chart_id,fat,snf,price,fat_step,snf_step) VALUES(?,?,?,?,?,?)
                """, id, formula.baseFat(), formula.baseSnf(), formula.basePrice(),
                formula.fatStep(), formula.snfStep());
            audit.record(actor, "Pricing formula published", id);
        }
    }

    static BigDecimal unitPrice(Formula formula, BigDecimal fat, BigDecimal snf) {
        // Steps are rupees per 0.1 percentage point. Round only after combining both adjustments.
        BigDecimal price = formula.basePrice()
            .add(fat.subtract(formula.baseFat()).movePointRight(1).multiply(formula.fatStep()))
            .add(snf.subtract(formula.baseSnf()).movePointRight(1).multiply(formula.snfStep()))
            .setScale(2, RoundingMode.HALF_UP);
        if (price.signum() <= 0 || price.precision() > 8) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Calculated rate must be between ₹0.01 and ₹999999.99 per litre. Check the readings and formula.");
        }
        return price;
    }

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public long collect(Collection c, String actor) {
        if (c.expectedOperator() != null && !c.expectedOperator().equalsIgnoreCase(actor)) {
            throw conflict("Sign in as the operator who recorded the collection");
        }
        var farmer = lockFarmer(c.farmerId());
        var existing = existing(c.key());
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
                : unitPrice(new Formula(c.milkType(), rs.getBigDecimal("fat"), rs.getBigDecimal("snf"),
                    rs.getBigDecimal("price"), rs.getBigDecimal("fat_step"), rs.getBigDecimal("snf_step")),
                    c.fat(), c.snf()),
            c.fat(), c.snf(), c.chartId(), c.milkType(), c.occurredAt().withNano(0));
        if (prices.isEmpty()) {
            throw conflict("No matching approved rate. Review the chart and collection inputs");
        }
        BigDecimal price = prices.getFirst();
        BigDecimal amount = price.multiply(c.litres()).setScale(2, RoundingMode.HALF_UP);
        BigDecimal after = balance(c.farmerId()).add(amount);
        db.update("""
            INSERT INTO dairy_entry(request_key,farmer_id,kind,occurred_at,milk_type,shift_name,litres,
                fat,snf,chart_id,price,amount,balance_after,operator_email,note,farmer_name,weight_kg)
            VALUES(?,?,'Collection',?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """, c.key().toString(), c.farmerId(), c.occurredAt().withNano(0), c.milkType(), c.shift(),
            c.litres(), c.fat(), c.snf(), c.chartId(), price, amount, after, actor, c.note(),
            farmer.get("name"), c.weightKg());
        long id = lastId();
        String language = farmer.get("language").toString();
        var centre = settings.read();
        String msg = ReceiptMessage.render(centre.get("centre_name").toString(), settings.administratorName(),
            c, language, price, amount, after);
        receipts.enqueue(id, c.channel(), msg, farmer, centre);
        audit.record(actor, "Collection saved", id);
        return id;
    }

    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public long pay(Payment p, String actor) {
        var farmer = lockFarmer(p.farmerId());
        var existing = existing(p.key());
        if (!existing.isEmpty()) {
            var e = existing.getFirst();
            return replay(e, actor.equals(e.get("operator_email")) && "Payment".equals(e.get("kind"))
                && p.farmerId() == ((Number)e.get("farmer_id")).longValue()
                && p.amount().negate().compareTo((BigDecimal)e.get("amount")) == 0
                && p.note().equals(e.get("note")));
        }
        BigDecimal after = balance(p.farmerId()).subtract(p.amount());
        if (after.signum() < 0) {
            throw conflict("Payment exceeds the outstanding balance");
        }
        db.update("""
            INSERT INTO dairy_entry(request_key,farmer_id,kind,occurred_at,amount,balance_after,operator_email,note,farmer_name)
            VALUES(?,?,'Payment',?,?,?,?,?,?)
            """, p.key().toString(), p.farmerId(), LocalDateTime.now(CENTER_ZONE), p.amount().negate(),
            after, actor, p.note(), farmer.get("name"));
        long id = lastId();
        audit.record(actor, "Payment posted", id);
        return id;
    }

    Map<String, Object> lockFarmer(long id) {
        var rows = db.queryForList("SELECT * FROM dairy_farmer WHERE id=? AND deleted_at IS NULL FOR UPDATE", id);
        if (rows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Farmer not found");
        }
        return rows.getFirst();
    }

    BigDecimal balance(long id) {
        return db.queryForObject("SELECT COALESCE(SUM(amount),0) FROM dairy_entry WHERE farmer_id=?",
            BigDecimal.class, id);
    }

    List<Map<String, Object>> existing(UUID key) {
        return db.queryForList("""
            SELECT e.*, COALESCE(n.requested_channel,n.channel) AS channel
            FROM dairy_entry e LEFT JOIN dairy_notice n ON n.entry_id=e.id
            WHERE e.request_key=?
            """, key.toString());
    }

    long replay(Map<String, Object> row, boolean matches) {
        if (!matches) {
            throw conflict("This request key already identifies a different transaction");
        }
        return ((Number)row.get("id")).longValue();
    }

    long lastId() {
        return db.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
    }

    ResponseStatusException conflict(String reason) {
        return new ResponseStatusException(HttpStatus.CONFLICT, reason);
    }

    public String checkReceipt(long entryId, boolean admin) {
        return receipts.check(entryId, admin);
    }
}
