package com.dipak.dairyflow.security;

import com.dipak.dairyflow.entity.Role;
import com.dipak.dairyflow.repository.UserRepository;
import jakarta.servlet.DispatcherType;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.core.session.SessionRegistryImpl;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.authentication.session.CompositeSessionAuthenticationStrategy;
import org.springframework.security.web.authentication.session.RegisterSessionAuthenticationStrategy;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.security.web.session.HttpSessionEventPublisher;
import tools.jackson.databind.ObjectMapper;

@Configuration
class SecurityConfig {

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    AuthenticationManager authenticationManager(UserRepository users, PasswordEncoder passwords) {
        var provider = new DaoAuthenticationProvider(email -> {
            var account = users.findByEmailIgnoreCase(email.strip())
                .orElseThrow(() -> new UsernameNotFoundException("Invalid credentials"));
            String hash = account.getPassword();
            boolean hasPassword = hash != null && !hash.isBlank();
            return User.withUsername(account.getEmail())
                .password(hasPassword ? hash : "")
                .disabled(!Boolean.TRUE.equals(account.getEnabled()) || !hasPassword)
                .roles(account.getRoles().stream().map(Role::code).distinct().toArray(String[]::new))
                .build();
        });
        provider.setPasswordEncoder(passwords);
        return new ProviderManager(provider);
    }

    @Bean
    HttpSessionSecurityContextRepository sessionContexts() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    HttpSessionCsrfTokenRepository csrfTokens() {
        return new HttpSessionCsrfTokenRepository();
    }

    @Bean
    SessionRegistry sessionRegistry() {
        return new SessionRegistryImpl();
    }

    @Bean
    HttpSessionEventPublisher sessionEvents() {
        return new HttpSessionEventPublisher();
    }

    @Bean
    SessionAuthenticationStrategy sessionOnLogin(HttpSessionCsrfTokenRepository tokens, SessionRegistry sessions) {
        return new CompositeSessionAuthenticationStrategy(List.of(
            new ChangeSessionIdAuthenticationStrategy(), new CsrfAuthenticationStrategy(tokens),
            new RegisterSessionAuthenticationStrategy(sessions)));
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http, HttpSessionSecurityContextRepository contexts,
                                 HttpSessionCsrfTokenRepository tokens, ObjectMapper json,
                                 SessionRegistry sessions,
                                 @Value("${server.servlet.session.cookie.name}") String sessionCookie) throws Exception {
        return http
            .securityContext(context -> context.securityContextRepository(contexts))
            .csrf(csrf -> csrf.csrfTokenRepository(tokens))
            .requestCache(cache -> cache.disable())
            .sessionManagement(manager -> manager.maximumSessions(-1).sessionRegistry(sessions)
                .expiredSessionStrategy(event -> {
                    var response = event.getResponse();
                    response.setStatus(401);
                    response.setContentType("application/json");
                    json.writeValue(response.getOutputStream(), Map.of("code", "UNAUTHENTICATED"));
                }))
            .authorizeHttpRequests(auth -> auth
                .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                .requestMatchers(HttpMethod.GET, "/health", "/status", "/auth/csrf").permitAll()
                .requestMatchers(HttpMethod.POST, "/auth/login").permitAll()
                .requestMatchers(HttpMethod.GET, "/auth/me").hasAnyRole("ADMIN", "OPERATOR")
                .requestMatchers(HttpMethod.PUT, "/auth/profile").hasAnyRole("ADMIN", "OPERATOR")
                .requestMatchers(HttpMethod.POST, "/auth/password").hasAnyRole("ADMIN", "OPERATOR")
                .requestMatchers(HttpMethod.POST, "/admin/users").hasRole("ADMIN")
                .requestMatchers(HttpMethod.POST, "/dairy/payments").hasAnyRole("ADMIN", "OPERATOR")
                .requestMatchers("/dairy/admin/**").hasRole("ADMIN")
                .requestMatchers("/dairy/**").hasAnyRole("ADMIN", "OPERATOR")
                .anyRequest().denyAll())
            .exceptionHandling(errors -> errors
                .authenticationEntryPoint((request, response, cause) -> {
                    response.setStatus(401);
                    response.setContentType("application/json");
                    json.writeValue(response.getOutputStream(), Map.of("code", "UNAUTHENTICATED"));
                })
                .accessDeniedHandler((request, response, cause) -> {
                    response.setStatus(403);
                    response.setContentType("application/json");
                    json.writeValue(response.getOutputStream(), Map.of("code",
                        cause instanceof CsrfException ? "CSRF_FAILED" : "ACCESS_DENIED"));
                }))
            .logout(logout -> logout.logoutUrl("/auth/logout").deleteCookies(sessionCookie)
                .logoutSuccessHandler((request, response, authentication) -> response.setStatus(204)))
            .build();
    }
}
