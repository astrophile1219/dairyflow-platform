package com.dipak.dairyflow.dto.request;

import com.dipak.dairyflow.validation.InputRules;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CentreSettingsRequest(
    @NotBlank @Size(max = 80) @Pattern(regexp = InputRules.PLACE) String name,
    @NotNull @Pattern(regexp = "SMS|WhatsApp") String defaultChannel
) {}
