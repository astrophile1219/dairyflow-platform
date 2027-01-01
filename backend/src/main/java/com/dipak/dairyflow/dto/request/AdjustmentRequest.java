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

public record AdjustmentRequest(
    @NotNull UUID key, @Positive long farmerId,
    @NotNull @Pattern(regexp = "Opening|Adjustment|Reversal") String kind,
    @Digits(integer = 10, fraction = 2) BigDecimal amount, @Positive Long reversesId,
    @NotBlank @Size(max = 250) @Pattern(regexp = InputRules.NOTE) String reason
) {}
