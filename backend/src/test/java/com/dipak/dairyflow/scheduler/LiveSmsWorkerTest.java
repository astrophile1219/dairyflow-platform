package com.dipak.dairyflow.scheduler;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.dipak.dairyflow.integration.AndroidSmsGateway;
import com.dipak.dairyflow.service.SmsReceiptService;
import com.dipak.dairyflow.service.SmsRoutingService;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.transaction.support.TransactionTemplate;

class LiveSmsWorkerTest {
    private long addCollection(JdbcTemplate db, long farmer, String actor, String requestKey, int balance) {
        db.update("""
            INSERT INTO dairy_entry(request_key,farmer_id,kind,occurred_at,amount,balance_after,
                operator_email,note,farmer_name) VALUES(?,?,'Collection',NOW(),50,?,?,'','Test')
            """, requestKey, farmer, balance, actor);
        return db.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "DAIRY_SMS_TEST_DB_URL", matches = "jdbc:mysql:.*")
    void dispatchesOnlyApprovedSnapshotsAndNeverRepeatsUncertainSubmissions() {
        var source = new DriverManagerDataSource(System.getenv("DAIRY_SMS_TEST_DB_URL"),
            System.getenv("DAIRY_SMS_TEST_USER"), System.getenv("DAIRY_SMS_TEST_PASSWORD"));
        var tx = new TransactionTemplate(new DataSourceTransactionManager(source));
        var db = new JdbcTemplate(source);
        var gateway = mock(AndroidSmsGateway.class);
        var routes = mock(SmsRoutingService.class);
        when(routes.current(anyBoolean())).thenReturn(gateway);
        when(gateway.route()).thenReturn("local");
        String actor = "sender@example.test";
        String sender = "+12025550198";
        String recipient = "0123456789";
        when(gateway.sim()).thenReturn(2);
        when(gateway.send(anyString(), eq(recipient), eq("Test receipt")))
            .thenReturn(new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.ACCEPTED, "sms123"),
                new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.UNKNOWN, null),
                new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.UNAUTHORIZED, null),
                new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.OFFLINE, null),
                new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.ACCEPTED, "sms456"),
                new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.OFFLINE, null));
        var queue = new SmsReceiptService(db, routes, new MockEnvironment(), tx);
        var worker = new LiveSmsWorker(db, tx, routes);
        tx.executeWithoutResult(status -> {
            status.setRollbackOnly();
            // A centre that previously opted out must still queue, deliver and retry new receipts.
            db.update("UPDATE dairy_settings SET notifications_enabled=FALSE WHERE id=1");
            assertEquals(0, db.queryForObject("SELECT COUNT(*) FROM dairy_notice WHERE live_sms", Integer.class));
            db.update("INSERT INTO tbl_users(email,mobile,enabled) VALUES(?,?,TRUE)", actor, sender);
            db.update("""
                INSERT INTO dairy_farmer(name,farmer_code,mobile,village,milk_type,language,registered_on,receipt_consent)
                VALUES('Test','F09876543210',?,'Test','Cow','en-IN',CURDATE(),FALSE)
                """, recipient);
            long farmer = db.queryForObject("SELECT LAST_INSERT_ID()", Long.class);
            int balance = 0;
            for (String expected : new String[]{"Accepted", "Unknown", "Failed", "Retrying", "Suppressed"}) {
                balance += 50;
                long id = addCollection(db, farmer, actor, UUID.randomUUID().toString(), balance);
                queue.enqueue(id, "WhatsApp", "Test receipt",
                    Map.of("mobile", recipient, "language", "en-IN"));
                if (expected.equals("Suppressed")) {
                    db.update("UPDATE dairy_farmer SET mobile='0123456788' WHERE id=?", farmer);
                }
                when(gateway.sim()).thenReturn(1);
                worker.dispatch();
                assertEquals("Queued", db.queryForObject("SELECT status FROM dairy_notice WHERE entry_id=?", String.class, id));
                when(gateway.sim()).thenReturn(2);
                worker.dispatch();
                worker.dispatch();
                assertEquals(expected, db.queryForObject("SELECT status FROM dairy_notice WHERE entry_id=?", String.class, id));
                if (expected.equals("Accepted")) {
                    String key = db.queryForObject("SELECT request_key FROM dairy_entry WHERE id=?", String.class, id);
                    when(gateway.lookup(key)).thenReturn(
                        new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.SENT, key),
                        new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.DELIVERED, key));
                    for (String state : new String[]{"Sent", "Delivered"}) {
                        db.update("UPDATE dairy_notice SET check_after=NOW(6) WHERE entry_id=?", id);
                        queue.track();
                        assertEquals(state, db.queryForObject("SELECT status FROM dairy_notice WHERE entry_id=?", String.class, id));
                    }
                    assertEquals(1, db.queryForObject("SELECT attempts FROM dairy_notice WHERE entry_id=?", Integer.class, id));
                }
                if (expected.equals("Unknown")) {
                    String key = db.queryForObject("SELECT request_key FROM dairy_entry WHERE id=?", String.class, id);
                    when(gateway.lookup(key)).thenReturn(
                        new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.UNAUTHORIZED, null),
                        new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.MISSING, null),
                        new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.ACCEPTED, key));
                    assertTrue(queue.check(id, true).contains("login rejected"));
                    assertTrue(queue.check(id, true).contains("not found"));
                    assertEquals("Unknown", db.queryForObject("SELECT status FROM dairy_notice WHERE entry_id=?", String.class, id));
                    assertTrue(queue.check(id, true).contains("confirmed"));
                    assertEquals("Accepted", db.queryForObject("SELECT status FROM dairy_notice WHERE entry_id=?", String.class, id));
                    assertEquals(1, db.queryForObject("SELECT attempts FROM dairy_notice WHERE entry_id=?", Integer.class, id));
                }
                if (expected.equals("Failed")) {
                    assertTrue(db.queryForObject("SELECT failure_reason FROM dairy_notice WHERE entry_id=?", String.class, id)
                        .contains("login rejected"));
                }
                if (expected.equals("Retrying")) {
                    db.update("UPDATE dairy_notice SET next_attempt_at=NOW(6) WHERE entry_id=?", id);
                    new LiveSmsWorker(db, tx, routes).dispatch();
                    assertEquals("Accepted", db.queryForObject("SELECT status FROM dairy_notice WHERE entry_id=?", String.class, id));
                    assertEquals(2, db.queryForObject("SELECT attempts FROM dairy_notice WHERE entry_id=?", Integer.class, id));
                }
            }
            // Simulate two interruptions using new receipt jobs and a replacement worker.
            db.update("UPDATE dairy_farmer SET mobile=? WHERE id=?", recipient, farmer);
            for (String initial : new String[]{"Retrying", "Sending"}) {
                String requestKey = UUID.randomUUID().toString();
                balance += 50;
                long id = addCollection(db, farmer, actor, requestKey, balance);
                queue.enqueue(id, "SMS", "Test receipt",
                    Map.of("mobile", recipient, "language", "en-IN"));
                db.update("""
                    UPDATE dairy_notice SET status=?, attempts=1, queued_at=NOW(6)-INTERVAL 25 HOUR,
                        next_attempt_at=NOW(6)-INTERVAL 1 MINUTE WHERE entry_id=?
                    """, initial, id);
                var replacement = new LiveSmsWorker(db, tx, routes);
                replacement.dispatch();
                replacement.dispatch();
                boolean retry = initial.equals("Retrying");
                assertEquals(retry ? "Retrying" : "Unknown",
                    db.queryForObject("SELECT status FROM dairy_notice WHERE entry_id=?", String.class, id));
                verify(gateway, times(retry ? 1 : 0)).send(eq(requestKey), anyString(), anyString());
                assertEquals(50, db.queryForObject("SELECT amount FROM dairy_entry WHERE id=?", Integer.class, id));
                assertEquals(balance, db.queryForObject("SELECT balance_after FROM dairy_entry WHERE id=?", Integer.class, id));
            }
            verify(gateway, times(6)).send(anyString(), eq(recipient), eq("Test receipt"));
            var failures = db.queryForList("SELECT entry_id FROM dairy_notice WHERE live_sms AND status IN ('Failed','Retrying') ORDER BY entry_id", Long.class);
            assertEquals(2, failures.size());
            long first = failures.getFirst();
            assertEquals(1, queue.retry(first));
            assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> queue.retry(first));
            assertEquals(1, queue.retry(null));
            assertEquals(0, queue.retry(null));
            String firstKey = db.queryForObject("SELECT request_key FROM dairy_entry WHERE id=?", String.class, first);
            when(gateway.send(anyString(), eq(recipient), eq("Test receipt"))).thenAnswer(call ->
                new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.ACCEPTED, call.getArgument(0)));
            worker.dispatch();
            verify(gateway, times(8)).send(anyString(), eq(recipient), eq("Test receipt"));
            assertEquals(2, db.queryForObject("SELECT attempts FROM dairy_notice WHERE entry_id=?",Integer.class,first));
            when(gateway.lookup(firstKey)).thenReturn(new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.REJECTED,firstKey));
            queue.check(first,true);
            String replacementKey = db.queryForObject("SELECT submission_id FROM dairy_notice WHERE entry_id=?", String.class,first);
            assertNotNull(replacementKey);
            assertNotEquals(firstKey, replacementKey);
            db.update("UPDATE dairy_notice SET next_attempt_at=NOW(6) WHERE entry_id=?",first);
            worker.dispatch();
            worker.dispatch();
            verify(gateway,times(1)).send(eq(replacementKey),anyString(),anyString());
            when(gateway.lookup(replacementKey)).thenReturn(new AndroidSmsGateway.Result(AndroidSmsGateway.Outcome.DELIVERED,replacementKey));
            queue.check(first,true);
            assertEquals(java.util.List.of("Delivered","Accepted","Sending","Failed","Accepted","Sending","Queued","Failed","Sending","Queued"),
                queue.history(first,Long.MAX_VALUE).stream().map(event -> event.get("status")).toList());
            assertEquals(0, queue.retry(null));
            long unknown = db.queryForObject("SELECT entry_id FROM dairy_notice WHERE live_sms AND status='Unknown'",Long.class);
            queue.resolve(unknown);
            assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> queue.retry(unknown));
            assertEquals("Resolved", queue.history(unknown,Long.MAX_VALUE).getFirst().get("status"));
        });
    }
}
