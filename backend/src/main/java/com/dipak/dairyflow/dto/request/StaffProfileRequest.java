package com.dipak.dairyflow.dto.request;

import com.dipak.dairyflow.validation.InputRules;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record StaffProfileRequest(
    @NotBlank @Size(max = 255) @Pattern(regexp = InputRules.PERSON) String name,
    @NotBlank @Pattern(regexp = InputRules.SENDER) String mobile
) {
    public static String normalize(String mobile) {
        return mobile == null || mobile.startsWith("+") ? mobile : "+91" + mobile;
    }
}
