package com.dipak.authapp.dairy;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.Principal;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import org.springframework.core.env.Environment;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/dairy/farmers/{id}/messages")
class FarmerMessages {
    private final JdbcTemplate db;
    private final TransactionTemplate transactions;
    private final DairyService dairy;
    private final TwilioMessaging provider;
    private final boolean demo;

    FarmerMessages(JdbcTemplate db, TransactionTemplate transactions, DairyService dairy,
            TwilioMessaging provider, Environment env) {
        this.db = db;
        this.transactions = transactions;
        this.dairy = dairy;
        this.provider = provider;
        demo = env.matchesProfiles("demo & !prod");
    }

    record Message(@NotNull UUID key, @NotNull @Pattern(regexp = "SMS|WhatsApp") String channel,
            @NotNull @Pattern(regexp = "[0-9]{10}") String expectedMobile,
            @NotBlank @Size(max = 640) @Pattern(regexp = "[\\P{Cc}\\r\\n]*") String body,
            @AssertTrue boolean consent) {}

    @GetMapping
    Map<String, Object> options(@PathVariable long id) {
        var numbers = db.queryForList("SELECT mobile FROM dairy_farmer WHERE id=? AND deleted_at IS NULL",
                String.class, id);
        if (numbers.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        return Map.of("mobile", numbers.getFirst(), "demo", demo,
                "SMS", provider.available("SMS"), "WhatsApp", provider.available("WhatsApp"));
    }

    @PostMapping
    Map<String, String> send(@PathVariable long id, @Valid @RequestBody Message request, Principal user) {
        if (!demo && !provider.available(request.channel())) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        }
        String key = request.key().toString();
        String actor = user.getName();
        String fingerprint = fingerprint(request);
        try {
            transactions.executeWithoutResult(tx -> {
                var farmer = dairy.lockFarmer(id);
                if (!request.expectedMobile().equals(farmer.get("mobile"))) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT);
                }
                db.update("""
                    INSERT INTO dairy_message_request(request_key, farmer_id, actor, channel, fingerprint, outcome)
                    VALUES(?,?,?,?,?,'Pending')
                    """, key, id, actor, request.channel(), fingerprint);
            });
        } catch (DuplicateKeyException duplicate) {
            var prior = db.queryForList("""
                SELECT outcome FROM dairy_message_request WHERE request_key=? AND farmer_id=?
                    AND actor=? AND channel=? AND fingerprint=?
                """, String.class, key, id, actor, request.channel(), fingerprint);
            if (prior.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT);
            return Map.of("outcome", prior.getFirst());
        }
        // An external request must never run inside the farmer's balance transaction.
        var result = demo ? new TwilioMessaging.Result("Simulated", null)
                : provider.send(request.channel(), request.expectedMobile(), request.body());
        db.update("UPDATE dairy_message_request SET outcome=?, provider_reference=? WHERE request_key=?",
                result.outcome(), result.reference(), key);
        return Map.of("outcome", result.outcome());
    }

    private static String fingerprint(Message request) {
        try {
            byte[] content = (request.expectedMobile() + request.body()).getBytes(StandardCharsets.UTF_8);
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
