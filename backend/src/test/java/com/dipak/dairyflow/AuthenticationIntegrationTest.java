package com.dipak.dairyflow;

import static org.assertj.core.api.Assertions.assertThat;

import com.dipak.dairyflow.dto.request.UserRequest;
import com.dipak.dairyflow.repository.UserRepository;
import com.dipak.dairyflow.service.UserService;
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AuthenticationIntegrationTest {
    private static final String ADMIN_EMAIL = "admin@example.test";
    private static final String ADMIN_PASSWORD = UUID.randomUUID().toString();
    private static final String OPERATOR_PASSWORD = UUID.randomUUID().toString();

    @LocalServerPort
    int port;

    @Autowired
    ObjectMapper json;

    @Autowired
    UserRepository users;

    @Autowired
    PasswordEncoder passwords;

    @Autowired
    UserService staff;

    @Test
    void bootstrapCannotReplaceCredentialsOrAddAnAdministratorOnRestart() {
        String original = users.findByEmailIgnoreCase(ADMIN_EMAIL).orElseThrow().getPassword();
        staff.bootstrapAdmin(new UserRequest("", "Administrator", "", null, null));
        staff.bootstrapAdmin(new UserRequest(ADMIN_EMAIL, "Administrator", UUID.randomUUID().toString(), null, null));
        assertThat(users.findByEmailIgnoreCase(ADMIN_EMAIL).orElseThrow().getPassword()).isEqualTo(original);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> staff.bootstrapAdmin(
            new UserRequest("second@example.test", "Administrator", UUID.randomUUID().toString(), null, null)))
            .isInstanceOf(IllegalStateException.class);
        assertThat(users.existsByEmailIgnoreCase("second@example.test")).isFalse();
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        String mysql = System.getenv("DAIRYFLOW_TEST_DB_URL");
        properties.add("server.servlet.session.cookie.secure", () -> false);
        properties.add("DAIRY_SMSGATE_CLOUD_ENABLED", () -> false);
        properties.add("DAIRY_ANDROID_SMS_ENABLED", () -> false);
        properties.add("ADMIN_EMAIL", () -> ADMIN_EMAIL);
        properties.add("ADMIN_PASSWORD", () -> ADMIN_PASSWORD);
        if (mysql != null) {
            properties.add("spring.datasource.url", () -> mysql);
            properties.add("spring.datasource.username", () -> System.getenv("DAIRYFLOW_TEST_DB_USER"));
            properties.add("spring.datasource.password", () -> System.getenv("DAIRYFLOW_TEST_DB_PASSWORD"));
            return;
        }
        properties.add("spring.datasource.url", () -> "jdbc:h2:mem:auth-review;MODE=MySQL;DB_CLOSE_DELAY=-1");
        properties.add("spring.datasource.username", () -> "sa");
        properties.add("spring.datasource.password", () -> "");
        properties.add("spring.flyway.enabled", () -> false);
        properties.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        properties.add("spring.jpa.defer-datasource-initialization", () -> true);
        properties.add("spring.sql.init.data-locations", () -> "classpath:auth-test-roles.sql");
    }

    @Test
    void staffAuthenticationAndAuthorizationThroughHttp() throws Exception {
        var admin = new StaffClient();
        var operator = new StaffClient();
        String email = "operator-" + UUID.randomUUID() + "@example.test";
        var newUser = Map.of("email", email, "password", OPERATOR_PASSWORD, "name", "Test Operator",
            "mobile", "0123456789");

        admin.expect("GET", "/health", null, null, 200, null);
        admin.expect("GET", "/status", null, null, 200, null);
        admin.expect("GET", "/auth/me", null, null, 401, "UNAUTHENTICATED");
        var adminLogin = Map.of("email", ADMIN_EMAIL, "password", ADMIN_PASSWORD);
        var initial = admin.expect("GET", "/auth/csrf", null, null, 200, null);
        String beforeLogin = initial.headers().firstValue("Set-Cookie").orElseThrow();
        assertThat(beforeLogin).contains("AUTHAPPSESSION=", "HttpOnly", "SameSite=Lax");
        String token = read(initial).get("token").asString();
        admin.expect("POST", "/auth/login", adminLogin, null, 403, "CSRF_FAILED");
        admin.expect("POST", "/auth/login", Map.of("email", ADMIN_EMAIL, "password", "wrong"),
            token, 401, "INVALID_CREDENTIALS");
        var login = admin.expect("POST", "/auth/login", adminLogin, token, 200, null);
        assertThat(login.headers().firstValue("Set-Cookie").orElseThrow().split(";")[0])
            .isNotEqualTo(beforeLogin.split(";")[0]);
        assertRole(read(login), "ADMIN");
        assertRole(read(admin.expect("GET", "/auth/me", null, null, 200, null)), "ADMIN");

        admin.expect("POST", "/admin/users", newUser, token, 403, "CSRF_FAILED");
        String adminCsrf = admin.csrf();
        var invalidFarmer = Map.of("name", "Test Farmer", "mobile", "abc", "village", "Test",
            "language", "en-IN", "milkType", "Cow", "active", true, "farmerNumber", "001");
        var invalid = admin.expect("POST", "/dairy/farmers", invalidFarmer, adminCsrf, 400, null);
        assertThat(read(invalid).get("message").asString()).isEqualTo("Enter exactly 10 digits for the mobile number.");
        var disabled = admin.expect("POST", "/dairy/admin/sms/test",
            Map.of("mode", "cloud", "sim", 1, "revision", 0), adminCsrf, 400, null);
        assertThat(read(disabled).get("message").asString()).isEqualTo("Gateway configuration is disabled on this server.");
        for (String channel : new String[]{"SMS", "WhatsApp"}) {
            admin.expect("POST", "/dairy/farmers/1/messages", Map.of(
                "key", UUID.randomUUID().toString(), "channel", channel, "expectedMobile", "0100000001",
                "body", "Synthetic message", "consent", true), adminCsrf, 503, null);
        }
        admin.expect("GET", "/dairy/admin/sms", null, null, 200, null);
        admin.expect("PUT", "/dairy/admin/sms", Map.of(), null, 403, "CSRF_FAILED");
        var profile = Map.of("name", "Test Staff", "mobile", "+12025550199");
        admin.expect("PUT", "/auth/profile", profile, null, 403, "CSRF_FAILED");
        assertRole(read(admin.expect("PUT", "/auth/profile", profile, adminCsrf, 200, null)), "ADMIN");
        admin.expect("POST", "/admin/users", Map.of("email", email, "password", OPERATOR_PASSWORD,
            "name", "Test Operator", "roleIds", new int[]{1}), adminCsrf, 400, "INVALID_REQUEST");
        var created = read(admin.expect("POST", "/admin/users", newUser, adminCsrf, 201, null));
        assertRole(created, "OPERATOR");
        assertThat(created.get("mobile").asString()).isEqualTo("+910123456789");
        var stored = users.findByEmailIgnoreCase(email).orElseThrow();
        assertThat(stored.getPassword()).isNotEqualTo(OPERATOR_PASSWORD);
        assertThat(passwords.matches(OPERATOR_PASSWORD, stored.getPassword())).isTrue();
        admin.expect("POST", "/admin/users", Map.of("email", email.toUpperCase(java.util.Locale.ROOT),
            "password", OPERATOR_PASSWORD, "name", "Test Operator"), adminCsrf, 409, "EMAIL_IN_USE");

        String anonymousOperatorToken = operator.csrf();
        operator.expect("PUT", "/auth/profile", profile, anonymousOperatorToken, 401, "UNAUTHENTICATED");
        operator.expect("POST", "/auth/login", Map.of("email", email, "password", OPERATOR_PASSWORD,
            "mobile", "0123456788"), anonymousOperatorToken, 401, "INVALID_CREDENTIALS");
        operator.expect("POST", "/admin/users", newUser, anonymousOperatorToken, 401, "UNAUTHENTICATED");
        operator.expect("POST", "/auth/login", Map.of("email", email.toUpperCase(java.util.Locale.ROOT),
            "password", OPERATOR_PASSWORD), anonymousOperatorToken, 200, null);
        assertRole(read(operator.expect("GET", "/auth/me", null, null, 200, null)), "OPERATOR");
        String operatorCsrf = operator.csrf();
        operator.expect("GET", "/dairy/admin/sms", null, null, 403, "ACCESS_DENIED");
        operator.expect("POST", "/dairy/admin/sms/test", Map.of(), operatorCsrf, 403, "ACCESS_DENIED");
        operator.expect("PUT", "/dairy/admin/sms", Map.of(), operatorCsrf, 403, "ACCESS_DENIED");
        operator.expect("PUT", "/auth/profile", Map.of("name", "Test", "mobile", "01234abc89"),
            operatorCsrf, 400, "INVALID_REQUEST");
        assertRole(read(operator.expect("PUT", "/auth/profile", profile, operatorCsrf, 200, null)), "OPERATOR");
        assertThat(read(operator.expect("GET", "/auth/me", null, null, 200, null))
            .get("mobile").asString()).isEqualTo(profile.get("mobile"));
        operator.expect("POST", "/admin/users", newUser, operatorCsrf, 403, "ACCESS_DENIED");
        operator.expect("GET", "/dairy/admin/audit", null, null, 403, "ACCESS_DENIED");
        operator.expect("POST", "/auth/logout", null, null, 403, "CSRF_FAILED");
        operator.expect("POST", "/auth/logout", null, operatorCsrf, 204, null);
        operator.expect("GET", "/auth/me", null, null, 401, "UNAUTHENTICATED");

        stored.setEnabled(false);
        users.saveAndFlush(stored);
        operator.expect("POST", "/auth/login", Map.of("email", email, "password", OPERATOR_PASSWORD),
            operator.csrf(), 401, "INVALID_CREDENTIALS");
        var other = new StaffClient();
        other.expect("POST", "/auth/login", adminLogin, other.csrf(), 200, null);
        String next = UUID.randomUUID().toString();
        var change = Map.of("currentPassword", ADMIN_PASSWORD, "newPassword", next);
        admin.expect("POST", "/auth/password", change, null, 403, "CSRF_FAILED");
        admin.expect("POST", "/auth/password", Map.of("currentPassword", "wrong", "newPassword", next),
            adminCsrf, 400, "CURRENT_PASSWORD_INCORRECT");
        admin.expect("POST", "/auth/password", change, adminCsrf, 204, null);
        admin.expect("GET", "/auth/me", null, null, 401, "UNAUTHENTICATED");
        other.expect("GET", "/dairy/workspace", null, null, 401, "UNAUTHENTICATED");
        other.expect("PUT", "/auth/profile", profile, other.csrf(), 401, "UNAUTHENTICATED");
        admin.expect("POST", "/auth/login", adminLogin, admin.csrf(), 401, "INVALID_CREDENTIALS");
        admin.expect("POST", "/auth/login", Map.of("email", ADMIN_EMAIL, "password", next), admin.csrf(), 200, null);
        admin.expect("POST", "/auth/logout", null, admin.csrf(), 204, null);
        admin.expect("GET", "/dairy/admin/sms", null, null, 401, "UNAUTHENTICATED");
        admin.expect("GET", "/auth/me", null, null, 401, "UNAUTHENTICATED");
    }

    private void assertRole(JsonNode identity, String role) {
        assertThat(identity.has("password")).isFalse();
        assertThat(identity.get("roles").size()).isEqualTo(1);
        assertThat(identity.get("roles").get(0).get("name").asString()).isEqualTo(role);
    }

    private JsonNode read(HttpResponse<String> response) {
        return json.readTree(response.body());
    }

    private final class StaffClient {
        private final HttpClient client = HttpClient.newBuilder()
            .cookieHandler(new CookieManager(null, CookiePolicy.ACCEPT_ALL)).build();

        private String csrf() throws Exception {
            return read(expect("GET", "/auth/csrf", null, null, 200, null)).get("token").asString();
        }

        private HttpResponse<String> expect(String method, String path, Object body, String csrf,
                                            int status, String errorCode) throws Exception {
            var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1" + path));
            if (csrf != null) {
                request.header("X-CSRF-TOKEN", csrf);
            }
            if (body != null) {
                request.header("Content-Type", "application/json");
            }
            var payload = body == null ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body));
            var response = client.send(request.method(method, payload).build(), HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode()).as("%s %s", method, path).isEqualTo(status);
            if (errorCode != null) {
                assertThat(read(response).get("code").asString()).isEqualTo(errorCode);
            }
            return response;
        }
    }
}
