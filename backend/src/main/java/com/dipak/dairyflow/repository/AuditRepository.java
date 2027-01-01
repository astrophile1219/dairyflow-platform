package com.dipak.dairyflow.repository;

import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class AuditRepository {
    private final JdbcTemplate db;

    public AuditRepository(JdbcTemplate db) {
        this.db = db;
    }

    public void record(String actor, String operation, long id) {
        db.update("INSERT INTO dairy_audit(actor,operation,reference_id) VALUES(?,?,?)", actor, operation, id);
    }

    public List<Map<String, Object>> recent() {
        return db.queryForList("SELECT * FROM dairy_audit ORDER BY id DESC LIMIT 500");
    }
}
