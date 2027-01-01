package com.dipak.dairyflow.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {
    private final JdbcTemplate db;

    public HealthController(JdbcTemplate db) {
        this.db = db;
    }

    @GetMapping({"/health", "/status"})
    public ResponseEntity<String> healthCheck() {
        try {
            if (Integer.valueOf(1).equals(db.queryForObject("SELECT 1", Integer.class))) {
                return ResponseEntity.ok("Backend is healthy 💚");
            }
        } catch (org.springframework.dao.DataAccessException unavailable) {
            // The unauthenticated probe must not expose hostnames or JDBC details.
        }
        return ResponseEntity.status(503).body("Database unavailable");
    }
}
