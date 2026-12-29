package com.dipak.authapp.dairy;

import com.dipak.authapp.validation.InputRules;
import jakarta.validation.constraints.*;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CentreSettings {
    public record Settings(@NotBlank @Size(max = 80) @Pattern(regexp = InputRules.PLACE) String name,
                           @NotNull @Pattern(regexp = "SMS|WhatsApp") String defaultChannel,
                           boolean notificationsEnabled) {}

    private final JdbcTemplate db;
    private final DairyAudit audit;

    public CentreSettings(JdbcTemplate db, DairyAudit audit) {
        this.db = db;
        this.audit = audit;
    }

    public Map<String, Object> read() {
        return db.queryForMap("""
            SELECT centre_name, default_channel, notifications_enabled, cleared_through_farmer_id, storage_id
            FROM dairy_settings WHERE id=1
            """);
    }

    // This installation has a single centre. Operator saves use its original enabled admin.
    String administratorName() {
        return db.queryForList("""
            SELECT u.name FROM tbl_users u
            JOIN user_roles ur ON ur.user_id=u.id JOIN tbl_roles r ON r.id=ur.role_id
            WHERE r.name IN ('ADMIN','ROLE_ADMIN') AND u.enabled AND NULLIF(TRIM(u.name),'') IS NOT NULL
            ORDER BY u.id LIMIT 1
            """, String.class).stream().findFirst().orElse("Administrator");
    }

    @Transactional
    public void save(Settings s, String actor) {
        db.update("UPDATE dairy_settings SET centre_name=?,default_channel=?,notifications_enabled=? WHERE id=1",
            s.name().strip(), s.defaultChannel(), s.notificationsEnabled());
        audit.record(actor, "Settings updated", 1);
    }
}
