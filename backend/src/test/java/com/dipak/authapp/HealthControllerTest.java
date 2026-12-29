package com.dipak.authapp;

import com.dipak.authapp.controllers.HealthController;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.CannotGetJdbcConnectionException;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class HealthControllerTest {
    @Test
    void reportsAnOutageAndRecoveryWithoutDisclosingDatabaseDetails() {
        JdbcTemplate db = mock(JdbcTemplate.class);
        when(db.queryForObject("SELECT 1", Integer.class))
            .thenThrow(new CannotGetJdbcConnectionException("sensitive details")).thenReturn(1);
        var controller = new HealthController(db);
        var outage = controller.healthCheck();
        assertEquals(503, outage.getStatusCode().value());
        assertEquals("Database unavailable", outage.getBody());
        assertEquals(200, controller.healthCheck().getStatusCode().value());
    }
}
