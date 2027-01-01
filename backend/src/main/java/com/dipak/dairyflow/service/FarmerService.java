package com.dipak.dairyflow.service;

import com.dipak.dairyflow.dto.request.FarmerRequest;
import com.dipak.dairyflow.repository.AuditRepository;
import com.dipak.dairyflow.repository.LedgerRepository;
import java.time.LocalDate;
import java.time.LocalDateTime;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class FarmerService {
    private final JdbcTemplate db;
    private final LedgerRepository ledger;
    private final AuditRepository audit;
    private final SmsReceiptService receipts;

    @Transactional
    public long save(Long id, FarmerRequest f) {
        // Older clients saved Indian numbers with their country code.
        if (db.queryForObject("SELECT COUNT(*) FROM dairy_farmer WHERE registered_mobile IN (?, ?, ?) AND id<>?",
                Integer.class, f.mobile(), "91" + f.mobile(), "+91" + f.mobile(), id == null ? 0L : id) > 0) {
            throw DairyService.conflict("A farmer with this mobile number already exists.");
        }
        if (id == null) {
            String code = f.farmerNumber();
            if (code == null || code.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Farmer ID is required.");
            }
            try {
                db.update("""
                    INSERT INTO dairy_farmer(farmer_code,name,mobile,village,milk_type,language,active,registered_on,address)
                    VALUES(?,?,?,?,?,?,?,?,?)
                    """, code, f.name().strip(), f.mobile(), f.village().strip(), f.milkType(), f.language(),
                    f.active(), LocalDate.now(DairyService.CENTER_ZONE), f.address());
            } catch (DuplicateKeyException duplicate) {
                if (db.queryForObject("SELECT COUNT(*) FROM dairy_farmer WHERE farmer_code=?", Integer.class, code) > 0) {
                    throw DairyService.conflict("This farmer ID is already in use.");
                }
                throw DairyService.conflict("A farmer with this mobile number already exists.");
            }
            long created = ledger.lastId();
            if (!f.active()) updateEligibility(created, false);
            audit.record(actor(), "Farmer registered", created);
            return created;
        }
        var previous = ledger.lockFarmer(id);
        if (!f.milkType().equals(previous.get("milk_type"))) {
            db.update("""
                INSERT INTO dairy_farmer_type_history(farmer_id,until_day,milk_type) VALUES(?,?,?)
                ON DUPLICATE KEY UPDATE milk_type=milk_type
                """, id, LocalDate.now(DairyService.CENTER_ZONE), previous.get("milk_type"));
        }
        if (Boolean.TRUE.equals(previous.get("active")) != f.active()) updateEligibility(id, f.active());
        db.update("""
            UPDATE dairy_farmer SET name=?,mobile=?,village=?,milk_type=?,language=?,active=?,
                address=COALESCE(?,address)
            WHERE id=?
            """, f.name().strip(), f.mobile(), f.village().strip(), f.milkType(), f.language(), f.active(), f.address(), id);
        audit.record(actor(), "Farmer updated", id);
        return id;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void deleteFarmer(long id) {
        ledger.lockFarmer(id);
        if (ledger.balance(id).signum() != 0) throw DairyService.conflict("Settle the farmer balance before deletion.");
        db.update("UPDATE dairy_farmer SET active=FALSE, deleted_at=? WHERE id=?",
            LocalDateTime.now(DairyService.CENTER_ZONE), id);
        receipts.suppressForFarmer(id, "Farmer deleted");
        audit.record(actor(), "Farmer deleted", id);
    }

    private void updateEligibility(long id, boolean active) {
        LocalDate today = LocalDate.now(DairyService.CENTER_ZONE);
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
        var auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? "system" : auth.getName();
    }
}
