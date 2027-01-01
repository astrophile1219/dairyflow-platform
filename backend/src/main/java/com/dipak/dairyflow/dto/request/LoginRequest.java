package com.dipak.dairyflow.dto.request;

import com.dipak.dairyflow.validation.InputRules;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record LoginRequest(
    @NotBlank @Email @Size(max = 254) String email,
    @NotBlank @Size(max = 72) String password,
    @Pattern(regexp = InputRules.SENDER) String mobile
) {
    @Override
    public String toString() {
        return "LoginRequest[redacted]";
    }
}
