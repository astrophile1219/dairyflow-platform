package com.dipak.authapp.dtos.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PasswordChange(
    @NotBlank @Size(max = 72) String currentPassword,
    @NotBlank @Size(min = 12, max = 72) String newPassword
) {
    @Override
    public String toString() {
        return "PasswordChange[redacted]";
    }
}
