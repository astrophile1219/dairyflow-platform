package com.dipak.authapp.services.impl;

import com.dipak.authapp.dtos.request.StaffProfile;
import com.dipak.authapp.dtos.request.UserRequestDTO;
import com.dipak.authapp.dtos.response.RoleResponseDTO;
import com.dipak.authapp.dtos.response.UserResponseDTO;
import com.dipak.authapp.entities.Provider;
import com.dipak.authapp.entities.User;
import com.dipak.authapp.repositories.RoleRepository;
import com.dipak.authapp.repositories.UserRepository;
import com.dipak.authapp.services.UserService;
import jakarta.validation.Validator;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class UserServiceImpl implements UserService {
    private final UserRepository userRepository;
    private final RoleRepository roles;
    private final PasswordEncoder passwords;
    private final Validator validator;

    @Override
    @Transactional
    public UserResponseDTO createUser(UserRequestDTO userDTO) {
        if (userRepository.existsByEmailIgnoreCase(normalizeEmail(userDTO.email()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "EMAIL_IN_USE");
        }
        return toResponse(saveUser(userDTO, "OPERATOR"));
    }

    @Override
    @Transactional(readOnly = true)
    public UserResponseDTO currentUser(String email) {
        return userRepository.findByEmailIgnoreCase(email)
            .filter(user -> Boolean.TRUE.equals(user.getEnabled()))
            .map(UserServiceImpl::toResponse)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
    }

    private User lockAccount(String email) {
        return userRepository.findForUpdateByEmail(email)
            .filter(user -> Boolean.TRUE.equals(user.getEnabled()))
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED"));
    }

    @Override
    @Transactional
    public UserResponseDTO confirmMobile(String email, String mobile) {
        var account = lockAccount(email);
        String sender = StaffProfile.normalize(mobile);
        if (account.getMobile() == null) {
            account.setMobile(sender);
        } else if (!account.getMobile().equals(sender)) {
            throw new org.springframework.security.authentication.BadCredentialsException("Invalid credentials");
        }
        return toResponse(account);
    }

    @Override
    @Transactional
    public UserResponseDTO updateProfile(String email, StaffProfile profile) {
        var account = lockAccount(email);
        account.setName(profile.name().strip());
        account.setMobile(StaffProfile.normalize(profile.mobile()));
        return toResponse(account);
    }

    @Override
    @Transactional(isolation = org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public void bootstrapAdmin(UserRequestDTO userDTO) {
        // Serialize concurrent first boots on the role row created by Flyway.
        roles.findForUpdateByName("ADMIN").orElseThrow(() -> new IllegalStateException("Missing ADMIN role."));
        if (userRepository.existsByRoles_NameIn(Set.of("ADMIN", "ROLE_ADMIN"))) {
            if (userDTO.email().isBlank() && userDTO.password().isBlank()) return;
            var existing = userRepository.findByEmailIgnoreCase(normalizeEmail(userDTO.email()));
            if (existing.isPresent() && Boolean.TRUE.equals(existing.get().getEnabled())
                    && existing.get().getRoles().stream().anyMatch(role -> "ADMIN".equals(role.code()))) {
                return; // Restarting must never overwrite the stored password.
            }
            throw new IllegalStateException("This database already has an administrator. Remove ADMIN_EMAIL and ADMIN_PASSWORD.");
        }
        if (!validator.validate(userDTO).isEmpty() || !fitsBcrypt(userDTO.password())) {
            throw new IllegalArgumentException("First startup requires ADMIN_EMAIL and ADMIN_PASSWORD (12–72 characters, at most 72 UTF-8 bytes). Check optional ADMIN_MOBILE.");
        }
        if (userRepository.existsByEmailIgnoreCase(normalizeEmail(userDTO.email()))) {
            throw new IllegalStateException("The initial admin email is already in use.");
        }
        saveUser(userDTO, "ADMIN");
    }

    private User saveUser(UserRequestDTO input, String roleCode) {
        if (!fitsBcrypt(input.password())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST");
        }
        var role = roles.findByName(roleCode).orElseThrow(() -> new IllegalStateException("Required role is missing."));
        var user = User.builder()
            .email(normalizeEmail(input.email()))
            .name(input.name().strip())
            .mobile(StaffProfile.normalize(input.mobile()))
            .password(passwords.encode(input.password()))
            .image(input.image())
            .roles(new HashSet<>(Set.of(role)))
            .enabled(true)
            .build();
        try {
            return userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException conflict) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "EMAIL_IN_USE");
        }
    }

    private static UserResponseDTO toResponse(User user) {
        return UserResponseDTO.builder().id(user.getId()).email(user.getEmail()).name(user.getName())
            .mobile(user.getMobile()).image(user.getImage()).enabled(user.getEnabled()).provider(Provider.LOCAL)
            .roles(user.getRoles().stream().map(role -> new RoleResponseDTO(role.getId(), role.code()))
                .collect(Collectors.toSet()))
            .createdAt(user.getCreatedAt()).updatedAt(user.getUpdatedAt()).build();
    }

    private static String normalizeEmail(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }

    private static boolean fitsBcrypt(String password) {
        return password.getBytes(StandardCharsets.UTF_8).length <= 72;
    }

}
