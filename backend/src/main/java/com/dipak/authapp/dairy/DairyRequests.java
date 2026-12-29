package com.dipak.authapp.dairy;

import com.dipak.authapp.validation.InputRules;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public final class DairyRequests {
    private DairyRequests() {}

    public record Farmer(
        @NotBlank @Size(max = 100) @Pattern(regexp = InputRules.PERSON) String name,
        @NotNull @Pattern(regexp = "[0-9]{10}") String mobile,
        @NotBlank @Size(max = 100) @Pattern(regexp = InputRules.PLACE) String village,
        @NotNull @Pattern(regexp = "Cow|Buffalo|Both") String milkType,
        @NotNull @Pattern(regexp = "en-IN|kn-IN|mr-IN") String language,
        @NotNull Boolean active, Boolean receiptConsent,
        @Pattern(regexp = "[A-Za-z0-9][A-Za-z0-9_-]{0,23}") String farmerNumber,
        @Size(max = 250) @Pattern(regexp = InputRules.NOTE) String address
    ) {}

    public record Collection(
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

    public record Payment(
        @NotNull UUID key, @Positive long farmerId,
        @NotNull @Positive @Digits(integer = 10, fraction = 2) BigDecimal amount,
        @NotBlank @Size(max = 250) @Pattern(regexp = InputRules.NOTE) String note
    ) {}

    public record Rate(
        @NotNull @Positive @Digits(integer = 2, fraction = 2) BigDecimal fat,
        @NotNull @Positive @Digits(integer = 2, fraction = 2) BigDecimal snf,
        @NotNull @Positive @Digits(integer = 6, fraction = 2) BigDecimal price
    ) {}

    public record Formula(
        @NotNull @Pattern(regexp = "Cow|Buffalo") String milkType,
        @NotNull @Positive @Digits(integer = 2, fraction = 2) BigDecimal baseFat,
        @NotNull @Positive @Digits(integer = 2, fraction = 2) BigDecimal baseSnf,
        @NotNull @Positive @Digits(integer = 6, fraction = 2) BigDecimal basePrice,
        @NotNull @PositiveOrZero @Digits(integer = 6, fraction = 2) BigDecimal fatStep,
        @NotNull @PositiveOrZero @Digits(integer = 6, fraction = 2) BigDecimal snfStep
    ) {}

    public record Pricing(
        @NotNull LocalDateTime effectiveAt,
        @NotEmpty @Size(max = 2) List<@NotNull @Valid Formula> formulas
    ) {}

    public record Adjustment(
        @NotNull UUID key, @Positive long farmerId,
        @NotNull @Pattern(regexp = "Opening|Adjustment|Reversal") String kind,
        @Digits(integer = 10, fraction = 2) BigDecimal amount, @Positive Long reversesId,
        @NotBlank @Size(max = 250) @Pattern(regexp = InputRules.NOTE) String reason
    ) {}

    public record Chart(
        @NotNull @Pattern(regexp = "Cow|Buffalo") String milkType,
        @NotNull LocalDateTime effectiveAt,
        @NotEmpty @Size(max = 5000) List<@NotNull @Valid Rate> rates
    ) {}
}
