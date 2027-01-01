package com.dipak.dairyflow.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;

public record ChartDraftRequest(
    @NotNull @Pattern(regexp = "Cow|Buffalo") String milkType,
    @PositiveOrZero long revision,
    @NotBlank @Size(max = 100000) String csv,
    LocalDateTime effectiveAt
) {}
