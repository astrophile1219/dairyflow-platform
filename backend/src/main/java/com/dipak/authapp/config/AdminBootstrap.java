package com.dipak.authapp.config;

import com.dipak.authapp.dtos.request.UserRequestDTO;
import com.dipak.authapp.services.UserService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.stereotype.Component;

@Component
class AdminBootstrap implements SmartInitializingSingleton {
    private final UserService users;
    private final String email;
    private final String password;
    private final String mobile;

    AdminBootstrap(UserService users, @Value("${ADMIN_EMAIL:${AUTHAPP_BOOTSTRAP_ADMIN_EMAIL:}}") String email,
                   @Value("${ADMIN_PASSWORD:${AUTHAPP_BOOTSTRAP_ADMIN_PASSWORD:}}") String password,
                   @Value("${ADMIN_MOBILE:}") String mobile) {
        this.mobile = mobile.isBlank() ? null : mobile;
        this.users = users;
        this.email = email;
        this.password = password;
    }

    @Override
    public void afterSingletonsInstantiated() {
        // Finish provisioning before the HTTP listener can report a healthy API.
        users.bootstrapAdmin(new UserRequestDTO(email.strip(), "Administrator", password, null, mobile));
    }
}
