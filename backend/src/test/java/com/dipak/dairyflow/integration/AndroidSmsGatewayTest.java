package com.dipak.dairyflow.integration;

import static org.junit.jupiter.api.Assertions.*;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import tools.jackson.databind.ObjectMapper;

class AndroidSmsGatewayTest {
    private MockEnvironment settings(String url) {
        return new MockEnvironment()
            .withProperty("DAIRY_ANDROID_SMS_ENABLED", "true")
            .withProperty("DAIRY_ANDROID_SMS_URL", url)
            .withProperty("DAIRY_ANDROID_SMS_USER", "device")
            .withProperty("DAIRY_ANDROID_SMS_PASSWORD", "synthetic")
            .withProperty("DAIRY_ANDROID_SMS_SIM", "2");
    }

    @Test
    void requiresAnExplicitPrivateRouteAndNeverRunsInDemo() {
        assertNull(new AndroidSmsGateway(new MockEnvironment()).sim());
        var env = settings("http://192.168.0.7:8080");
        env.setActiveProfiles("demo");
        assertNull(new AndroidSmsGateway(env).sim());
        for (String url : new String[]{"http://8.8.8.8:80", "http://example.org:8080",
                "http://user@192.168.1.1:8080", "http://10.0.0.1:80/path"}) {
            assertThrows(IllegalArgumentException.class, () -> AndroidSmsGateway.localEndpoint(url));
        }
        assertThrows(IllegalArgumentException.class, () -> new AndroidSmsGateway(
            settings("http://192.168.0.7:8080").withProperty("DAIRY_ANDROID_SMS_SIM", "0")));
    }

    @Test
    void submitsToLocalPhoneAndDistinguishesRejectionFromUnknown() throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var auth = new AtomicReference<String>();
        var payload = new AtomicReference<byte[]>();
        String key = UUID.randomUUID().toString();
        var status = new AtomicInteger(202);
        var lookupStatus = new AtomicInteger(404);
        var submissions = new AtomicInteger();
        var length = new AtomicReference<String>();
        var response = new AtomicReference<>("{\"id\":\"" + key + "\",\"state\":\"Pending\",\"extra\":true}");
        server.createContext("/message", exchange -> {
            try (exchange) {
                auth.set(exchange.getRequestHeaders().getFirst("Authorization"));
                int code;
                if (exchange.getRequestMethod().equals("GET") && exchange.getRequestURI().getPath().equals("/message/" + key)) {
                    code = lookupStatus.get();
                } else if (exchange.getRequestMethod().equals("POST") && exchange.getRequestURI().getPath().equals("/message")) {
                    submissions.incrementAndGet();
                    length.set(exchange.getRequestHeaders().getFirst("Content-Length"));
                    payload.set(exchange.getRequestBody().readAllBytes());
                    code = status.get();
                } else {
                    code = 400;
                }
                byte[] data = response.get().getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().add("Content-Type", "application/json");
                exchange.sendResponseHeaders(code, data.length);
                exchange.getResponseBody().write(data);
            }
        });
        server.start();
        var gateway = new AndroidSmsGateway(settings("http://127.0.0.1:" + server.getAddress().getPort()));
        String receipt = "दूध पावती 10 L, ₹417.50";
        try {
            for (int denied : new int[]{401, 403}) {
                lookupStatus.set(denied);
                assertEquals(AndroidSmsGateway.Outcome.UNAUTHORIZED, gateway.send(key, "0123456789", receipt).outcome());
            }
            lookupStatus.set(200);
            assertEquals(AndroidSmsGateway.Outcome.ACCEPTED, gateway.send(key, "0123456789", receipt).outcome());
            response.set("{\"id\":\"other\"}");
            assertEquals(AndroidSmsGateway.Outcome.UNKNOWN, gateway.send(key, "0123456789", receipt).outcome());
            assertEquals(0, submissions.get());
            response.set("{\"id\":\"" + key + "\",\"state\":\"Pending\"}");
            lookupStatus.set(404);
            var result = gateway.send(key, "0123456789", receipt);
            assertEquals(1, submissions.get());
            assertEquals(String.valueOf(payload.get().length), length.get());
            assertEquals(AndroidSmsGateway.Outcome.ACCEPTED, result.outcome());
            assertEquals(key, result.reference());
            assertEquals("Basic " + Base64.getEncoder().encodeToString("device:synthetic".getBytes(StandardCharsets.UTF_8)), auth.get());
            var body = new ObjectMapper().readTree(payload.get());
            assertEquals(key, body.get("id").asString());
            assertEquals(2, body.get("simNumber").asInt());
            assertEquals(1, body.get("phoneNumbers").size());
            assertEquals("+910123456789", body.get("phoneNumbers").get(0).asString());
            assertEquals(receipt, body.get("textMessage").get("text").asString());
            assertTrue(body.get("withDeliveryReport").asBoolean());
            response.set("{}");
            assertEquals(AndroidSmsGateway.Outcome.UNKNOWN, gateway.send(key, "0123456789", receipt).outcome());
            status.set(401);
            assertEquals(AndroidSmsGateway.Outcome.UNAUTHORIZED, gateway.send(key, "0123456789", receipt).outcome());
            status.set(400);
            assertEquals(AndroidSmsGateway.Outcome.REJECTED, gateway.send(key, "0123456789", receipt).outcome());
            for (int code : new int[]{409, 500}) {
                status.set(code);
                assertEquals(AndroidSmsGateway.Outcome.UNKNOWN, gateway.send(key, "0123456789", receipt).outcome());
            }
        } finally {
            server.stop(0);
        }
        assertEquals(AndroidSmsGateway.Outcome.OFFLINE, gateway.send(key, "0123456789", receipt).outcome());
    }
}
