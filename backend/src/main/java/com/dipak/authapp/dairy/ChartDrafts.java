package com.dipak.authapp.dairy;

import jakarta.validation.constraints.*;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ChartDrafts {
    public record Draft(@NotNull @Pattern(regexp = "Cow|Buffalo") String milkType,
                        @PositiveOrZero long revision, @NotBlank @Size(max = 100000) String csv,
                        LocalDateTime effectiveAt) {}

    private final JdbcTemplate db;

    public ChartDrafts(JdbcTemplate db) {
        this.db = db;
    }

    public List<Map<String, Object>> list() {
        return db.queryForList("SELECT * FROM dairy_chart_draft WHERE shift_name='Both' ORDER BY milk_type");
    }

    @Transactional
    public long save(Draft d, String actor) {
        if (d.revision() == 0) {
            db.update("""
                INSERT INTO dairy_chart_draft(milk_type,shift_name,csv_values,edited_by,revision,effective_at)
                VALUES(?,?,?,?,1,?)
                """, d.milkType(), "Both", d.csv(), actor, d.effectiveAt());
        } else if (db.update("""
            UPDATE dairy_chart_draft SET revision=revision+1,csv_values=?,edited_by=?,effective_at=COALESCE(?,effective_at)
            WHERE milk_type=? AND shift_name=? AND revision=?
            """, d.csv(), actor, d.effectiveAt(), d.milkType(), "Both", d.revision()) == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Draft changed. Reopen the latest version.");
        }
        return d.revision() + 1;
    }

    public void consume(String milkType, long revision) {
        if (db.update("DELETE FROM dairy_chart_draft WHERE milk_type=? AND shift_name=? AND revision=?",
            milkType, "Both", revision) == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Draft changed. Reopen the latest version.");
        }
    }
}
