package com.dipak.dairyflow.repository;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.web.server.ResponseStatusException;

@Repository
public class LedgerRepository {
    private final JdbcTemplate db;

    public LedgerRepository(JdbcTemplate db) {
        this.db = db;
    }

    public Map<String, Object> lockFarmer(long id) {
        var rows = db.queryForList("SELECT * FROM dairy_farmer WHERE id=? AND deleted_at IS NULL FOR UPDATE", id);
        if (rows.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Farmer not found");
        }
        return rows.getFirst();
    }

    public BigDecimal balance(long id) {
        return db.queryForObject("SELECT COALESCE(SUM(amount),0) FROM dairy_entry WHERE farmer_id=?",
            BigDecimal.class, id);
    }

    public List<Map<String, Object>> existing(UUID key) {
        return db.queryForList("""
            SELECT e.*, COALESCE(n.requested_channel,n.channel) AS channel
            FROM dairy_entry e LEFT JOIN dairy_notice n ON n.entry_id=e.id
            WHERE e.request_key=?
            """, key.toString());
    }

    public long lastId() {
        return db.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
    }
}
