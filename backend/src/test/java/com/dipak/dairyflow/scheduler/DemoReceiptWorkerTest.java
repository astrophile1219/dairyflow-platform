package com.dipak.dairyflow.scheduler;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.dipak.dairyflow.integration.DemoReceiptProvider;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class DemoReceiptWorkerTest {
    @Test
    void mockProviderReportsItsSimulatedReference() {
        var provider = new DemoReceiptProvider(false);
        assertEquals("demo-SMS-42", provider.dispatch(42, "SMS", "Demo receipt"));
    }

    @Test
    void workerSchedulesBackoffThenMarksFinalFailure() {
        var db = mock(JdbcTemplate.class);
        var worker = new DemoReceiptWorker(db, new DemoReceiptProvider(true));
        for (int previousAttempts = 0; previousAttempts < 3; previousAttempts++) {
            int attempt = previousAttempts + 1;
            when(db.queryForList(anyString())).thenReturn(List.of(Map.of(
                "entry_id", 42L, "channel", "SMS", "message", "Demo receipt", "attempts", previousAttempts)));
            worker.dispatch();
            verify(db).update(contains("next_attempt_at=TIMESTAMPADD"), eq(attempt == 3 ? "Failed" : "Retrying"),
                eq(attempt), eq("Simulated provider failure"), eq(5 << previousAttempts), eq(42L));
        }
    }
}
