package com.dipak.dairyflow.config;

import com.dipak.dairyflow.dto.request.UserRequest;
import com.dipak.dairyflow.service.UserService;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class AdminBootstrap implements SmartInitializingSingleton {
    private final UserService users;
    private final String email;
    private final String password;
    private final String mobile;

    AdminBootstrap(UserService users, @Value("${ADMIN_EMAIL:${DAIRYFLOW_BOOTSTRAP_ADMIN_EMAIL:}}") String email,
                   @Value("${ADMIN_PASSWORD:${DAIRYFLOW_BOOTSTRAP_ADMIN_PASSWORD:}}") String password,
                   @Value("${ADMIN_MOBILE:}") String mobile) {
        this.mobile = mobile.isBlank() ? null : mobile;
        this.users = users;
        this.email = email;
        this.password = password;
    }

    @Override
    public void afterSingletonsInstantiated() {
        // Finish provisioning before the HTTP listener can report a healthy API.
        users.bootstrapAdmin(new UserRequest(email.strip(), "Administrator", password, null, mobile));
    }
}
