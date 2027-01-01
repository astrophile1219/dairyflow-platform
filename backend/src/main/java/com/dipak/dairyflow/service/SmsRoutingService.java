package com.dipak.dairyflow.service;

import com.dipak.dairyflow.dto.request.SmsSettingsRequest;
import com.dipak.dairyflow.dto.response.SmsGatewayProfile;
import com.dipak.dairyflow.dto.response.SmsSettingsResponse;
import com.dipak.dairyflow.integration.AndroidSmsGateway;
import com.dipak.dairyflow.repository.AuditRepository;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
public class SmsRoutingService {
    private final JdbcTemplate db;
    private final AndroidSmsGateway local;
    private final AuditRepository audit;
    private final SecretKeySpec key;
    private final boolean demo;
    private final boolean setupOnly;
    private final ObjectMapper json = new ObjectMapper();
    private volatile Cached cached;

    private record Cached(long revision, AndroidSmsGateway gateway) {}
    private record Config(String username, String password, String device, int sim, String url) {
        @Override public String toString() { return "[protected SMSGate settings]"; }
    }
    private record Row(String mode, long revision, String cloudRoute, String cloudCipher,
                       String localRoute, String localCipher) {
        String route(boolean cloud) { return cloud ? cloudRoute : localRoute; }
        String data(boolean cloud) { return cloud ? cloudCipher : localCipher; }
    }

    @Autowired
    public SmsRoutingService(JdbcTemplate db, AndroidSmsGateway local, AuditRepository audit, Environment env) {
        this.db = db;
        this.local = local;
        this.audit = audit;
        demo = env.matchesProfiles("demo");
        setupOnly = env.getProperty("DAIRY_SMSGATE_SETUP_ONLY", Boolean.class, false);
        if (demo || !env.getProperty("DAIRY_SMSGATE_CLOUD_ENABLED", Boolean.class, false)) {
            key = null;
            return;
        }
        try {
            var path = Path.of(env.getRequiredProperty("DAIRY_SMSGATE_KEY_FILE"));
            byte[] secret = Base64.getDecoder().decode(Files.readString(path).strip());
            if (secret.length != 32) throw new IllegalArgumentException();
            key = new SecretKeySpec(secret, "AES");
        } catch (Exception ex) {
            throw new IllegalStateException("Check DAIRY_SMSGATE_KEY_FILE. Expected a Base64-encoded 32-byte key.");
        }
    }

    private Row row(boolean lock) {
        return db.queryForObject("SELECT mode, revision, cloud_route, cloud_config, local_route, local_config FROM dairy_sms_gateway WHERE id=1"
            + (lock ? " FOR UPDATE" : ""), (rs, i) -> new Row(rs.getString(1), rs.getLong(2),
                rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6)));
    }

    boolean setupOnly() { return setupOnly; }

    public AndroidSmsGateway current(boolean lock) {
        if (setupOnly || demo || (key == null && local.sim() == null)) return null;
        Row row = row(lock);
        boolean cloud = "cloud".equals(row.mode());
        if (!cloud && row.localCipher() == null) return local.sim() == null ? null : local;
        if (key == null || row.data(cloud) == null) return null;
        Cached last = cached;
        if (last != null && last.revision() == row.revision()) return last.gateway();
        try {
            var client = client(decrypt(row, cloud), row.route(cloud), cloud);
            cached = new Cached(row.revision(), client);
            return client;
        } catch (ResponseStatusException | IllegalArgumentException unavailable) {
            // An unreadable key must never block a collection or select another device.
            return null;
        }
    }

    private AndroidSmsGateway client(Config c, String route, boolean cloud) {
        return cloud ? new AndroidSmsGateway(c.username(), c.password(), c.device() == null ? "" : c.device(), c.sim(), route)
            : AndroidSmsGateway.local(c.url(), c.username(), c.password(), c.sim(), route);
    }

    private SmsGatewayProfile profile(Row row, boolean cloud) {
        if (row.data(cloud) == null) return new SmsGatewayProfile("", "", 1, "");
        Config c = decrypt(row, cloud);
        return new SmsGatewayProfile(c.username(), c.device(), c.sim(), cloud ? "" : c.url());
    }

    public SmsSettingsResponse view() {
        if (key == null) return new SmsSettingsResponse(false, local.sim() != null, "disabled", null, null, 0);
        Row row = row(false);
        return new SmsSettingsResponse(true, local.sim() != null && row.localCipher() == null, row.mode(),
            profile(row, true), profile(row, false), row.revision());
    }

    private static ResponseStatusException invalid(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private Config config(SmsSettingsRequest in, Row row) {
        boolean cloud = "cloud".equals(in.mode());
        if (!cloud && !"local".equals(in.mode())) throw invalid("Select Cloud Server or Local Server.");
        String url = cloud ? "" : in.url() == null ? "" : in.url().strip();
        if (!cloud) {
            try {
                var endpoint = AndroidSmsGateway.localEndpoint(url);
                if (!InetAddress.ofLiteral(endpoint.getHost()).isSiteLocalAddress()) throw new IllegalArgumentException();
            } catch (IllegalArgumentException ex) {
                throw invalid("Use the phone's private IPv4 URL and port, without a path.");
            }
        }
        String user = in.username() == null ? "" : in.username().strip();
        String password = in.password();
        if (password == null || password.isEmpty()) {
            if (row.data(cloud) == null) throw invalid("Enter your SMSGate password.");
            Config saved = decrypt(row, cloud);
            if (!user.equals(saved.username()) || (!cloud && !url.equals(saved.url()))) throw invalid("Enter the password for this account.");
            password = saved.password();
        }
        if (!user.matches("[^\\s:\\p{Cntrl}]{1,128}") || password.isBlank() || password.length() > 512
                || password.chars().anyMatch(Character::isISOControl) || in.sim() < 1 || in.sim() > 3) {
            throw invalid("Check your SMSGate login and SIM slot.");
        }
        return new Config(user, password, in.device(), in.sim(), url);
    }

    public List<String> test(SmsSettingsRequest input) {
        if (key == null) throw invalid("Gateway configuration is disabled on this server.");
        Config c = config(input, row(false));
        try {
            var ids = client(c, "test", "cloud".equals(input.mode())).devices();
            if (ids.isEmpty()) throw invalid("No matching active device. Check the service and SIM slot.");
            return ids;
        } catch (org.springframework.web.client.RestClientException ex) {
            throw invalid("Cannot verify SMSGate. Check the server address, network and credentials.");
        }
    }

    @Transactional
    public SmsSettingsResponse save(SmsSettingsRequest input, String actor, List<String> verified) {
        if (key == null) throw invalid("Gateway configuration is disabled on this server.");
        Row row = row(true);
        if (input.revision() != row.revision()) throw invalid("Settings changed. Reload the page.");
        String mode = input.mode();
        boolean cloud = "cloud".equals(mode);
        String route = row.route(cloud);
        Config c = config(input, row);
        if (c.device() == null || !verified.contains(c.device())) throw invalid("Select a verified device.");
        Config old = row.data(cloud) == null ? null : decrypt(row, cloud);
        if (old == null || !old.username().equals(c.username()) || !old.device().equals(c.device())
                || old.sim() != c.sim()) route = (cloud ? "" : "L-") + UUID.randomUUID();
        String ciphertext = encrypt(c, route);
        db.update(cloud
            ? "UPDATE dairy_sms_gateway SET mode=?, cloud_route=?, cloud_config=?, revision=revision+1 WHERE id=1"
            : "UPDATE dairy_sms_gateway SET mode=?, local_route=?, local_config=?, revision=revision+1 WHERE id=1",
            mode, route, ciphertext);
        // Only transfer jobs known not to have been submitted. In-flight and acknowledged
        // submissions keep their original provider identity, even across a mode change.
        db.update("""
            UPDATE dairy_notice SET sms_route=?, android_sim=?, next_attempt_at=NOW(6)
            WHERE live_sms=TRUE AND android_sim IS NOT NULL AND (provider_reference IS NULL OR submission_id IS NOT NULL)
              AND status IN ('Queued','Retrying','Failed')
            """, route, c.sim());
        audit.record(actor, "SMS gateway " + mode, 1);
        return view();
    }

    private Cipher cipher(int mode, byte[] nonce, String route) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(mode, key, new GCMParameterSpec(128, nonce));
        cipher.updateAAD(route.getBytes(StandardCharsets.UTF_8));
        return cipher;
    }

    private String encrypt(Config c, String route) {
        try {
            byte[] nonce = new byte[12];
            new SecureRandom().nextBytes(nonce);
            byte[] encrypted = cipher(Cipher.ENCRYPT_MODE, nonce, route).doFinal(json.writeValueAsBytes(c));
            return Base64.getEncoder().encodeToString(nonce) + "." + Base64.getEncoder().encodeToString(encrypted);
        } catch (Exception ex) {
            throw invalid("Unable to protect SMS credentials.");
        }
    }

    private Config decrypt(Row row, boolean cloud) {
        try {
            String[] parts = row.data(cloud).split("\\.", 2);
            byte[] nonce = Base64.getDecoder().decode(parts[0]);
            byte[] encrypted = Base64.getDecoder().decode(parts[1]);
            return json.readValue(cipher(Cipher.DECRYPT_MODE, nonce, row.route(cloud)).doFinal(encrypted), Config.class);
        } catch (Exception ex) {
            throw invalid("Cannot read SMS settings. Restore the original server key.");
        }
    }
}
