package com.dipak.dairyflow.dto.request;

import com.dipak.dairyflow.validation.InputRules;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.UUID;

public record PaymentRequest(
    @NotNull UUID key, @Positive long farmerId,
    @NotNull @Positive @Digits(integer = 10, fraction = 2) BigDecimal amount,
    @NotBlank @Size(max = 250) @Pattern(regexp = InputRules.NOTE) String note
) {}
