package com.dipak.authapp.controllers;

import com.dipak.authapp.dtos.request.StaffProfile;
import com.dipak.authapp.dtos.request.LoginRequest;
import com.dipak.authapp.dtos.request.PasswordChange;
import com.dipak.authapp.dtos.request.UserRequestDTO;
import com.dipak.authapp.dtos.response.UserResponseDTO;
import com.dipak.authapp.services.AuthenticationService;
import com.dipak.authapp.services.UserService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
class AuthController {
    private final AuthenticationService sessions;
    private final UserService users;

    @GetMapping("/auth/csrf")
    Map<String, String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken(), "headerName", token.getHeaderName());
    }

    @PostMapping("/auth/login")
    UserResponseDTO login(@Valid @RequestBody LoginRequest input, HttpServletRequest request,
                          HttpServletResponse response) {
        return sessions.login(input, request, response);
    }

    @GetMapping("/auth/me")
    UserResponseDTO me(Authentication authentication) {
        return users.currentUser(authentication.getName());
    }

    @PutMapping("/auth/profile")
    UserResponseDTO profile(@Valid @RequestBody StaffProfile profile, Authentication authentication) {
        return users.updateProfile(authentication.getName(), profile);
    }

    @PostMapping("/auth/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void password(@Valid @RequestBody PasswordChange input, Authentication authentication,
                  HttpServletRequest request, HttpServletResponse response) {
        sessions.rotate(authentication.getName(), input, request, response);
        sessions.endSessions(authentication, request);
    }

    @PostMapping("/admin/users")
    @ResponseStatus(HttpStatus.CREATED)
    UserResponseDTO createOperator(@Valid @RequestBody UserRequestDTO input) {
        return users.createUser(input);
    }
}
