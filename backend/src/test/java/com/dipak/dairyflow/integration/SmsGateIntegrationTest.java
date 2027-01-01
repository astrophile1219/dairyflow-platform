package com.dipak.dairyflow.integration;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

import com.dipak.dairyflow.dto.request.CollectionRequest;
import com.dipak.dairyflow.dto.request.SmsSettingsRequest;
import com.dipak.dairyflow.repository.AuditRepository;
import com.dipak.dairyflow.service.SmsRoutingService;
import com.dipak.dairyflow.util.ReceiptFormatter;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.ObjectMapper;

class SmsGateIntegrationTest {
    @Test
    void cloudRequestPreservesMarathiAndTracksDelivery() {
        var builder = RestClient.builder().baseUrl(AndroidSmsGateway.CLOUD.toString());
        var server = MockRestServiceServer.bindTo(builder).build();
        var client = new AndroidSmsGateway(builder.build(), "phone1", 1, "route");
        String url = AndroidSmsGateway.CLOUD + "/messages";
        String key = UUID.randomUUID().toString();
        var collection = new CollectionRequest(UUID.fromString(key), 1L,
            LocalDateTime.of(2026, 12, 20, 18, 45), "Buffalo", "Evening",
            new BigDecimal("10.000"), new BigDecimal("6.5"), new BigDecimal("9.5"),
            1L, "SMS", "private", "user", null);
        String text = ReceiptFormatter.render("चाचणी दूध केंद्र", "व्यवस्थापक", collection, "mr-IN",
            new BigDecimal("58"), new BigDecimal("580"), new BigDecimal("1250.50"));
        for (String part : List.of("चाचणी दूध केंद्र", "पाळी", "संध्याकाळ", "6:45 PM", "म्हैस", "10 L",
                "6.5% / 9.5%", "₹58.00", "मिळालेली रक्कम", "₹580.00", "एकूण बाकी", "₹1,250.50", "व्यवस्थापक")) {
            assertTrue(text.contains(part), part);
        }
        assertFalse(text.contains("private"));
        server.expect(requestTo(AndroidSmsGateway.CLOUD + "/devices"))
            .andRespond(withSuccess("[{\"id\":\"phone1\"},{\"id\":\"disabled\",\"state\":\"Disabled\"}]", MediaType.APPLICATION_JSON));
        server.expect(requestTo(url + "/" + key)).andRespond(withResourceNotFound());
        String response = "{\"id\":\"" + key + "\",\"state\":\"%s\"}";
        server.expect(requestTo(url)).andExpect(method(HttpMethod.POST)).andExpect(request -> {
            var bytes = ((org.springframework.mock.http.client.MockClientHttpRequest) request).getBodyAsBytes();
            var payload = new ObjectMapper().readTree(bytes);
            assertEquals(text, payload.get("textMessage").get("text").asString());
            assertEquals("phone1", payload.get("deviceId").asString());
            assertEquals(1, payload.get("simNumber").asInt());
            assertEquals(key, payload.get("id").asString());
            assertTrue(payload.get("withDeliveryReport").asBoolean());
        }).andRespond(withSuccess(response.formatted("Pending"), MediaType.APPLICATION_JSON));
        for (String state : List.of("Sent", "Delivered", "Failed")) {
            server.expect(requestTo(url + "/" + key)).andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(response.formatted(state), MediaType.APPLICATION_JSON));
        }
        assertEquals(List.of("phone1"), client.devices());
        assertEquals(AndroidSmsGateway.Outcome.ACCEPTED, client.send(key, "0123456789", text).outcome());
        assertEquals(AndroidSmsGateway.Outcome.SENT, client.lookup(key).outcome());
        assertEquals(AndroidSmsGateway.Outcome.DELIVERED, client.lookup(key).outcome());
        assertEquals(AndroidSmsGateway.Outcome.REJECTED, client.lookup(key).outcome());
        server.verify();
    }

    @Test
    void localChecksSimAndNeverRepeatsAcceptedSubmission() {
        var builder = RestClient.builder().baseUrl("http://192.168.1.5:8080");
        var server = MockRestServiceServer.bindTo(builder).build();
        var client = new AndroidSmsGateway(builder.build(), null, 2, "local");
        server.expect(requestTo("http://192.168.1.5:8080/device")).andRespond(withSuccess(
            "{\"id\":\"phone\",\"simCards\":[{\"simNumber\":2}]}", MediaType.APPLICATION_JSON));
        server.expect(requestTo("http://192.168.1.5:8080/message/existing")).andRespond(withSuccess(
            "{\"id\":\"existing\",\"state\":\"Sent\"}", MediaType.APPLICATION_JSON));
        assertEquals(List.of("phone"), client.devices());
        assertEquals(AndroidSmsGateway.Outcome.SENT, client.send("existing","0123456789","Test").outcome());
        server.verify();
        assertThrows(IllegalArgumentException.class, () ->
            AndroidSmsGateway.local("http://127.0.0.1:8080","user","private",1,"invalid"));
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "DAIRY_SMS_TEST_DB_URL", matches = "jdbc:mysql:.*")
    void protectsAndReloadsCredentials(@TempDir Path dir) throws Exception {
        var source = new DriverManagerDataSource(System.getenv("DAIRY_SMS_TEST_DB_URL"),
            System.getenv("DAIRY_SMS_TEST_USER"), System.getenv("DAIRY_SMS_TEST_PASSWORD"));
        var db = new JdbcTemplate(source);
        Path file = Files.writeString(dir.resolve("key"), java.util.Base64.getEncoder()
            .encodeToString(new java.security.SecureRandom().generateSeed(32)));
        var env = new MockEnvironment().withProperty("DAIRY_SMSGATE_CLOUD_ENABLED", "true")
            .withProperty("DAIRY_SMSGATE_KEY_FILE", file.toString());
        var local = new AndroidSmsGateway(env);
        new TransactionTemplate(new DataSourceTransactionManager(source)).executeWithoutResult(tx -> {
            tx.setRollbackOnly();
            var routes = new SmsRoutingService(db, local, new AuditRepository(db), env);
            var input = new SmsSettingsRequest("cloud", "user", "synthetic-secret", "phone1", 2, routes.view().revision(), "");
            var view = routes.save(input, "admin@example.test", List.of("phone1"));
            assertFalse(new ObjectMapper().writeValueAsString(view).contains("synthetic-secret"));
            assertFalse(db.queryForObject("SELECT cloud_config FROM dairy_sms_gateway", String.class).contains("synthetic-secret"));
            var restored = new SmsRoutingService(db, local, new AuditRepository(db), env);
            assertEquals(view, restored.view());
            assertEquals(2, restored.current(false).sim());
            var localInput = new SmsSettingsRequest("local", "sms", "test-local-secret", "phone2", 1,
                view.revision(), "http://192.168.1.10:8080");
            var switched = restored.save(localInput, "admin@example.test", List.of("phone2"));
            assertFalse(restored.current(false).cloud());
            assertEquals(1, restored.current(false).sim());
            assertEquals(view.cloud(), switched.cloud());
            assertFalse(db.queryForObject("SELECT local_config FROM dairy_sms_gateway", String.class)
                .contains("test-local-secret"));
            var changedHost = new SmsSettingsRequest("local","sms","","phone2",1,switched.revision(),
                "http://192.168.1.11:8080");
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> restored.save(changedHost, "admin@example.test", List.of("phone2")));
            var reactivate = new SmsSettingsRequest("cloud","user","","phone1",2,switched.revision(),"");
            view = restored.save(reactivate, "admin@example.test", List.of("phone1"));
            assertTrue(restored.current(false).cloud());
            assertEquals(switched.local(), view.local());
            var setup = new SmsRoutingService(db, local, new AuditRepository(db),
                env.withProperty("DAIRY_SMSGATE_SETUP_ONLY", "true"));
            assertEquals(view, setup.view());
            assertNull(setup.current(false));
            assertNull(setup.current(true));
            assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> restored.save(input, "admin@example.test", List.of("phone1")));
            db.update("UPDATE dairy_sms_gateway SET cloud_config='broken', revision=revision+1");
            assertNull(restored.current(false));
        });
    }
}
