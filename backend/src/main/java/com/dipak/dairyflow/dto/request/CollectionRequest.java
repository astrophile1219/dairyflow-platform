package com.dipak.dairyflow.dto.request;

import com.dipak.dairyflow.validation.InputRules;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

public record CollectionRequest(
    @NotNull UUID key, @Positive long farmerId,
    @NotNull LocalDateTime occurredAt,
    @NotNull @Pattern(regexp = "Cow|Buffalo") String milkType,
    @NotNull @Pattern(regexp = "Morning|Evening") String shift,
    @NotNull @Positive @Digits(integer = 6, fraction = 3) BigDecimal litres,
    @NotNull @Positive @Digits(integer = 2, fraction = 2) BigDecimal fat,
    @NotNull @Positive @Digits(integer = 2, fraction = 2) BigDecimal snf,
    @Positive long chartId,
    @NotNull @Pattern(regexp = "SMS|WhatsApp") String channel,
    @NotNull @Size(max = 250) @Pattern(regexp = InputRules.NOTE) String note,
    @Size(max = 254) String expectedOperator,
    @Positive @Digits(integer = 6, fraction = 3) BigDecimal weightKg
) {}
