package com.dipak.dairyflow.dto.request;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;

public record FarmerMessageRequest(
    @NotNull UUID key,
    @NotNull @Pattern(regexp = "SMS|WhatsApp") String channel,
    @NotNull @Pattern(regexp = "[0-9]{10}") String expectedMobile,
    @NotBlank @Size(max = 640) @Pattern(regexp = "[\\P{Cc}\\r\\n]*") String body,
    @AssertTrue boolean consent
) {}
