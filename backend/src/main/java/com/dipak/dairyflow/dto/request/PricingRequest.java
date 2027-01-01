package com.dipak.dairyflow.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.List;

public record PricingRequest(
    @NotNull LocalDateTime effectiveAt,
    @NotEmpty @Size(max = 2) List<@NotNull @Valid RateFormulaRequest> formulas
) {}
