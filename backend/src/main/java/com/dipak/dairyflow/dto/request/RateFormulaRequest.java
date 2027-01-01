package com.dipak.dairyflow.dto.request;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import java.math.BigDecimal;

public record RateFormulaRequest(
    @NotNull @Pattern(regexp = "Cow|Buffalo") String milkType,
    @NotNull @Positive @Digits(integer = 2, fraction = 2) BigDecimal baseFat,
    @NotNull @Positive @Digits(integer = 2, fraction = 2) BigDecimal baseSnf,
    @NotNull @Positive @Digits(integer = 6, fraction = 2) BigDecimal basePrice,
    @NotNull @PositiveOrZero @Digits(integer = 6, fraction = 2) BigDecimal fatStep,
    @NotNull @PositiveOrZero @Digits(integer = 6, fraction = 2) BigDecimal snfStep
) {}
