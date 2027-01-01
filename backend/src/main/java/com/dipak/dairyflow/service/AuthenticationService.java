package com.dipak.dairyflow.service;

import com.dipak.dairyflow.dto.request.LoginRequest;
import com.dipak.dairyflow.dto.request.PasswordChangeRequest;
import com.dipak.dairyflow.dto.response.UserResponse;
import com.dipak.dairyflow.repository.UserRepository;
import com.dipak.dairyflow.security.LoginThrottle;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.session.SessionInformation;
import org.springframework.security.core.session.SessionRegistry;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class AuthenticationService {
    private final AuthenticationManager authenticationManager;
    private final SessionAuthenticationStrategy onLogin;
    private final HttpSessionSecurityContextRepository contexts;
    private final UserService users;
    private final LoginThrottle throttle;

    private final UserRepository accounts;
    private final PasswordEncoder passwords;
    private final SessionRegistry sessions;

    private void checkLimit(HttpServletRequest request, HttpServletResponse response) {
        long wait = throttle.retryAfterSeconds(request.getRemoteAddr());
        if (wait > 0) {
            response.setHeader("Retry-After", Long.toString(wait));
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "LOGIN_RATE_LIMITED");
        }
    }

    @Transactional
    public void rotate(String email, PasswordChangeRequest input, HttpServletRequest request, HttpServletResponse response) {
        checkLimit(request, response);
        if (input.currentPassword().getBytes(StandardCharsets.UTF_8).length > 72 ||
            input.newPassword().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST");
        }
        var account = accounts.findForUpdateByEmail(email)
            .filter(user -> Boolean.TRUE.equals(user.getEnabled()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
        if (!passwords.matches(input.currentPassword(), account.getPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "CURRENT_PASSWORD_INCORRECT");
        }
        if (input.newPassword().equals(input.currentPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "USE_A_DIFFERENT_PASSWORD");
        }
        account.setPassword(passwords.encode(input.newPassword()));
    }

    public void endSessions(Authentication authentication, HttpServletRequest request) {
        sessions.getAllSessions(authentication.getPrincipal(), false).forEach(SessionInformation::expireNow);
        SecurityContextHolder.clearContext();
        request.getSession().invalidate();
    }

    public UserResponse login(LoginRequest login, HttpServletRequest request, HttpServletResponse response) {
        checkLimit(request, response);
        if (login.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new BadCredentialsException("Invalid credentials");
        }
        var token = UsernamePasswordAuthenticationToken.unauthenticated(login.email(), login.password());
        var authentication = authenticationManager.authenticate(token);
        var identity = login.mobile() == null ? users.currentUser(authentication.getName())
            : users.confirmMobile(authentication.getName(), login.mobile());
        onLogin.onAuthentication(authentication, request, response);
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return identity;
    }
}
