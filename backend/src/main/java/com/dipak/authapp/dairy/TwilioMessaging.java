package com.dipak.authapp.dairy;

import java.time.Duration;
import java.util.Map;
import org.springframework.core.env.Environment;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;

/** Legacy direct-message API only. Collections use AndroidSmsGateway exclusively. */
@Component
class TwilioMessaging {
    private final RestClient client;
    private final String account;
    private final Map<String, String> senders;
    private final boolean enabled;

    TwilioMessaging(Environment env) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(4));
        factory.setReadTimeout(Duration.ofSeconds(10));
        account = env.getProperty("DAIRY_TWILIO_ACCOUNT_SID", "");
        String key = env.getProperty("DAIRY_TWILIO_API_KEY", "");
        String secret = env.getProperty("DAIRY_TWILIO_API_SECRET", "");
        enabled = !env.matchesProfiles("demo") && env.getProperty("DAIRY_TWILIO_ENABLED", Boolean.class, false)
                && account.matches("AC[a-fA-F0-9]{32}") && key.matches("SK[a-fA-F0-9]{32}") && !secret.isBlank();
        client = RestClient.builder().baseUrl("https://api.twilio.com")
                .requestFactory(factory)
                .defaultHeaders(headers -> {
                    if (enabled) headers.setBasicAuth(key, secret);
                }).build();
        senders = Map.of("SMS", env.getProperty("DAIRY_TWILIO_SMS_FROM", ""),
                "WhatsApp", env.getProperty("DAIRY_TWILIO_WHATSAPP_FROM", ""));
    }

    boolean available(String channel) {
        return enabled && senders.getOrDefault(channel, "").matches("[+][1-9][0-9]{7,14}");
    }

    record Result(String outcome, String reference) {}
    @com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
    private record Response(String sid, String status) {}

    Result send(String channel, String mobile, String message) {
        if (!available(channel)) throw new IllegalStateException("Channel unavailable");
        return submit(client, account, channel, senders.get(channel), mobile, message);
    }

    static Result submit(RestClient client, String account, String channel, String sender, String mobile, String body) {
        String prefix = channel.equals("WhatsApp") ? "whatsapp:" : "";
        var fields = new LinkedMultiValueMap<String, String>();
        fields.add("From", prefix + sender);
        fields.add("To", prefix + "+91" + mobile);
        fields.add("Body", body);
        try {
            Response result = client.post().uri("/2010-04-01/Accounts/{account}/Messages.json", account)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(fields).retrieve().body(Response.class);
            if (result != null && result.sid() != null && result.sid().matches("[A-Za-z0-9]{1,64}")) {
                boolean failed = "failed".equals(result.status()) || "undelivered".equals(result.status());
                return new Result(failed ? "Rejected" : "Accepted", result.sid());
            }
        } catch (org.springframework.web.client.HttpClientErrorException rejected) {
            return new Result("Rejected", null);
        } catch (org.springframework.web.client.RestClientException uncertain) {
            // Never retry an ambiguous send, or expose the provider response to the browser.
        }
        return new Result("Unknown", null);
    }
}
