package com.dipak.dairyflow.integration;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import java.net.ConnectException;
import java.net.InetAddress;
import java.net.NoRouteToHostException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpConnectTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.ObjectMapper;

/** SMSGate endpoints are fixed for Cloud and limited to private IPv4 for Local. */
@Component
public class AndroidSmsGateway {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final RestClient client;
    private final Integer sim;
    private final String device;
    private final String route;
    private final String messages;

    @org.springframework.beans.factory.annotation.Autowired
    public AndroidSmsGateway(Environment env) {
        device = null;
        route = "local";
        messages = "/message";
        if (env.matchesProfiles("demo") || !env.getProperty("DAIRY_ANDROID_SMS_ENABLED", Boolean.class, false)) {
            client = null;
            sim = null;
            return;
        }
        URI endpoint = localEndpoint(env.getRequiredProperty("DAIRY_ANDROID_SMS_URL"));
        String user = env.getRequiredProperty("DAIRY_ANDROID_SMS_USER");
        String password = env.getRequiredProperty("DAIRY_ANDROID_SMS_PASSWORD");
        sim = env.getRequiredProperty("DAIRY_ANDROID_SMS_SIM", Integer.class);
        if (sim < 1 || sim > 3 || user.isBlank() || user.contains(":") || password.isBlank()) {
            throw new IllegalArgumentException("Check SMSGate login and SIM slot");
        }
        client = connect(endpoint, user, password);
    }

    static final URI CLOUD = URI.create("https://api.sms-gate.app/3rdparty/v1");

    public AndroidSmsGateway(String user, String password, String device, int sim, String route) {
        this(connect(CLOUD, user, password), device, sim, route);
    }

    public static AndroidSmsGateway local(String url, String user, String password, int sim, String route) {
        URI endpoint = localEndpoint(url);
        if (!InetAddress.ofLiteral(endpoint.getHost()).isSiteLocalAddress()) {
            throw new IllegalArgumentException("Choose the phone's private network address.");
        }
        return new AndroidSmsGateway(connect(endpoint, user, password), null, sim, route);
    }

    public AndroidSmsGateway(RestClient client, String device, int sim, String route) {
        this.client = client;
        this.device = device;
        this.sim = sim;
        this.route = route;
        messages = device == null ? "/message" : "/messages";
    }

    private static RestClient connect(URI endpoint, String user, String password) {
        var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3))
            .proxy(HttpClient.Builder.NO_PROXY).followRedirects(HttpClient.Redirect.NEVER)
            .version(HttpClient.Version.HTTP_1_1).build();
        var factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(10));
        return RestClient.builder().baseUrl(endpoint.toString()).requestFactory(factory)
            .defaultHeaders(h -> h.setBasicAuth(user, password, StandardCharsets.UTF_8)).build();
    }

    public static URI localEndpoint(String value) {
        if (!value.matches("https?://[0-9]{1,3}([.][0-9]{1,3}){3}:[0-9]{1,5}")) {
            throw new IllegalArgumentException("Use a private IPv4 address and port for SMSGate");
        }
        URI uri = URI.create(value);
        if (uri.getHost() != null && uri.getPort() > 0 && uri.getPort() <= 65535) {
            var address = InetAddress.ofLiteral(uri.getHost());
            if (address.isSiteLocalAddress() || address.isLoopbackAddress()) return uri;
        }
        throw new IllegalArgumentException("SMSGate requires a local address and a valid port");
    }

    public Integer sim() {
        return sim;
    }

    public String route() { return route; }
    public boolean cloud() { return device != null; }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record Device(String id, String state) {}

    public List<String> devices() {
        var body = client.get().uri(cloud() ? "/devices" : "/device").retrieve()
            .body(tools.jackson.databind.JsonNode.class);
        if (body == null) return List.of();
        var list = new java.util.ArrayList<Device>();
        for (var item : body.isArray() ? body.values() : List.of(body)) {
            var slots = item.path("simCards");
            if (!cloud() && slots.isArray() && !slots.isEmpty()
                    && slots.values().stream().noneMatch(s -> s.path("simNumber").asInt(0) == sim)) continue;
            list.add(JSON.treeToValue(item, Device.class));
        }
        return list.stream()
            .filter(d -> d.id() != null && (d.state() == null || "Active".equalsIgnoreCase(d.state())))
            .map(Device::id).toList();
    }

    public enum Outcome { ACCEPTED, SENT, DELIVERED, OFFLINE, REJECTED, UNAUTHORIZED, MISSING, UNKNOWN }
    public record Result(Outcome outcome, String reference) {}
    @JsonIgnoreProperties(ignoreUnknown = true)
    private record Response(String id, String state) {}

    private Result fromResponse(String key, Response body) {
        if (body == null || !key.equals(body.id())) return new Result(Outcome.UNKNOWN, null);
        return new Result(switch (String.valueOf(body.state()).toLowerCase(Locale.ROOT)) {
            case "failed", "cancelled", "canceled", "expired" -> Outcome.REJECTED;
            case "sent" -> Outcome.SENT;
            case "delivered" -> Outcome.DELIVERED;
            case "pending", "processed", "queued", "accepted", "null" -> Outcome.ACCEPTED;
            default -> Outcome.UNKNOWN;
        }, key);
    }

    // /health is public. This authenticated, read-only check also detects an earlier submission.
    public Result lookup(String key) {
        if (client == null || !key.matches("[a-zA-Z0-9_-]{1,80}")) throw new IllegalStateException("Invalid SMS route");
        try {
            var reply = client.get().uri(messages + "/{id}", key).retrieve().toEntity(Response.class);
            if (reply.getStatusCode().is2xxSuccessful()) return fromResponse(key, reply.getBody());
        } catch (HttpClientErrorException ex) {
            return switch (ex.getStatusCode().value()) {
                case 401, 403 -> new Result(Outcome.UNAUTHORIZED, null);
                case 408, 429 -> new Result(Outcome.OFFLINE, null);
                case 404 -> new Result(Outcome.MISSING, null);
                default -> new Result(Outcome.UNKNOWN, null);
            };
        } catch (org.springframework.web.client.HttpServerErrorException ex) {
            // A failing GET cannot have submitted a message.
            return new Result(Outcome.OFFLINE, null);
        } catch (ResourceAccessException ex) {
            return new Result(Outcome.OFFLINE, null);
        } catch (RestClientException ex) {
            // Neither an invalid response nor a server error proves absence.
        }
        return new Result(Outcome.UNKNOWN, null);
    }

    public Result send(String key, String mobile, String text) {
        if (!mobile.matches("[0-9]{10}")) throw new IllegalStateException("Invalid SMS route");
        Result existing = lookup(key);
        if (existing.outcome() != Outcome.MISSING) return existing;
        // A byte array gives the phone a fixed UTF-8 Content-Length, including for Marathi/Kannada.
        var body = new HashMap<String, Object>(Map.of("id", key, "phoneNumbers", List.of("+91" + mobile),
            "textMessage", Map.of("text", text), "simNumber", sim, "withDeliveryReport", true));
        if (cloud()) {
            body.put("deviceId", device);
            body.put("ttl", 86400);
        }
        byte[] payload = JSON.writeValueAsBytes(body);
        try {
            var reply = client.post().uri(messages).contentType(MediaType.APPLICATION_JSON)
                .contentLength(payload.length).body(payload)
                .retrieve().toEntity(Response.class);
            if (reply.getStatusCode().is2xxSuccessful()) return fromResponse(key, reply.getBody());
        } catch (HttpClientErrorException ex) {
            if (ex.getStatusCode().value() == 401 || ex.getStatusCode().value() == 403) {
                return new Result(Outcome.UNAUTHORIZED, null);
            }
            // A conflict may represent an earlier submission of this same collection.
            if (ex.getStatusCode().value() == 429) return new Result(Outcome.OFFLINE, null);
            if (ex.getStatusCode().value() != 409 && ex.getStatusCode().value() != 408) {
                return new Result(Outcome.REJECTED, null);
            }
        } catch (ResourceAccessException ex) {
            for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
                if (cause instanceof ConnectException || cause instanceof HttpConnectTimeoutException
                        || cause instanceof NoRouteToHostException) {
                    return new Result(Outcome.OFFLINE, null);
                }
            }
        } catch (RestClientException ex) {
            // Do not log receipt contents, credentials or raw responses, or repeat an uncertain submission.
        }
        return new Result(Outcome.UNKNOWN, null);
    }
}
