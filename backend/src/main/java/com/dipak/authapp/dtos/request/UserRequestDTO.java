package com.dipak.authapp.dtos.request;

import com.dipak.authapp.validation.InputRules;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UserRequestDTO(
    @NotBlank @Email @Pattern(regexp = InputRules.EMAIL) @Size(max = 254) String email,
    @NotBlank @Size(max = 255) @Pattern(regexp = InputRules.PERSON) String name,
    @NotBlank @Size(min = 12, max = 72) String password,
    @Size(max = 255) String image,
    @Pattern(regexp = InputRules.SENDER) String mobile
) {
    @Override
    public String toString() {
        return "UserRequestDTO[redacted]";
    }
}
