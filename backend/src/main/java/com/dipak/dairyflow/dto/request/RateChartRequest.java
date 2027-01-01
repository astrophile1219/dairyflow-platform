package com.dipak.dairyflow.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.List;

public record RateChartRequest(
    @NotNull @Pattern(regexp = "Cow|Buffalo") String milkType,
    @NotNull LocalDateTime effectiveAt,
    @NotEmpty @Size(max = 5000) List<@NotNull @Valid RateRequest> rates
) {}
