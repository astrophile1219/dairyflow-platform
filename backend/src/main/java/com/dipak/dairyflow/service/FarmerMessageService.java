package com.dipak.dairyflow.service;

import com.dipak.dairyflow.dto.request.FarmerMessageRequest;
import com.dipak.dairyflow.repository.LedgerRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import org.springframework.core.env.Environment;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

@Service
public class FarmerMessageService {
    private final JdbcTemplate db;
    private final TransactionTemplate transactions;
    private final LedgerRepository ledger;
    private final boolean demo;

    FarmerMessageService(JdbcTemplate db, TransactionTemplate transactions, LedgerRepository ledger,
            Environment env) {
        this.db = db;
        this.transactions = transactions;
        this.ledger = ledger;
        demo = env.matchesProfiles("demo & !prod");
    }

    public Map<String, Object> options(long id) {
        var numbers = db.queryForList("SELECT mobile FROM dairy_farmer WHERE id=? AND deleted_at IS NULL",
                String.class, id);
        if (numbers.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        // This compatibility API never dispatches automatic collection receipts.
        return Map.of("mobile", numbers.getFirst(), "demo", demo, "SMS", false, "WhatsApp", false);
    }

    public Map<String, String> send(long id, FarmerMessageRequest request, String actor) {
        if (!demo) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        }
        String key = request.key().toString();
        String fingerprint = fingerprint(request);
        try {
            transactions.executeWithoutResult(tx -> {
                var farmer = ledger.lockFarmer(id);
                if (!request.expectedMobile().equals(farmer.get("mobile"))) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT);
                }
                db.update("""
                    INSERT INTO dairy_message_request(request_key, farmer_id, actor, channel, fingerprint, outcome)
                    VALUES(?,?,?,?,?,'Simulated')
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
        return Map.of("outcome", "Simulated");
    }

    private static String fingerprint(FarmerMessageRequest request) {
        try {
            byte[] content = (request.expectedMobile() + request.body()).getBytes(StandardCharsets.UTF_8);
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }
}
