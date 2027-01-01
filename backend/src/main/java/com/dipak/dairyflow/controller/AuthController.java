package com.dipak.dairyflow.controller;

import com.dipak.dairyflow.dto.request.LoginRequest;
import com.dipak.dairyflow.dto.request.PasswordChangeRequest;
import com.dipak.dairyflow.dto.request.StaffProfileRequest;
import com.dipak.dairyflow.dto.request.UserRequest;
import com.dipak.dairyflow.dto.response.UserResponse;
import com.dipak.dairyflow.service.AuthenticationService;
import com.dipak.dairyflow.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class AuthController {
    private final AuthenticationService sessions;
    private final UserService users;

    @GetMapping("/auth/csrf")
    Map<String, String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken(), "headerName", token.getHeaderName());
    }

    @PostMapping("/auth/login")
    UserResponse login(@Valid @RequestBody LoginRequest input, HttpServletRequest request,
                          HttpServletResponse response) {
        return sessions.login(input, request, response);
    }

    @GetMapping("/auth/me")
    UserResponse me(Authentication authentication) {
        return users.currentUser(authentication.getName());
    }

    @PutMapping("/auth/profile")
    UserResponse profile(@Valid @RequestBody StaffProfileRequest profile, Authentication authentication) {
        return users.updateProfile(authentication.getName(), profile);
    }

    @PostMapping("/auth/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void password(@Valid @RequestBody PasswordChangeRequest input, Authentication authentication,
                  HttpServletRequest request, HttpServletResponse response) {
        sessions.rotate(authentication.getName(), input, request, response);
        sessions.endSessions(authentication, request);
    }

    @PostMapping("/admin/users")
    @ResponseStatus(HttpStatus.CREATED)
    UserResponse createOperator(@Valid @RequestBody UserRequest input) {
        return users.createUser(input);
    }
}
