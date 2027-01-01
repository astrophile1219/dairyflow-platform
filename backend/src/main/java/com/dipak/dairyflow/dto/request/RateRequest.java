package com.dipak.dairyflow.dto.request;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;

public record RateRequest(
    @NotNull @Positive @Digits(integer = 2, fraction = 2) BigDecimal fat,
    @NotNull @Positive @Digits(integer = 2, fraction = 2) BigDecimal snf,
    @NotNull @Positive @Digits(integer = 6, fraction = 2) BigDecimal price
) {}
