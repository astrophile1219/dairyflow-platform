package com.dipak.dairyflow.dto.request;

import com.dipak.dairyflow.validation.InputRules;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record FarmerRequest(
    @NotBlank @Size(max = 100) @Pattern(regexp = InputRules.PERSON) String name,
    @NotNull @Pattern(regexp = "[0-9]{10}") String mobile,
    @NotBlank @Size(max = 100) @Pattern(regexp = InputRules.PLACE) String village,
    @NotNull @Pattern(regexp = "Cow|Buffalo|Both") String milkType,
    @NotNull @Pattern(regexp = "en-IN|kn-IN|mr-IN") String language,
    @NotNull Boolean active,
    @Pattern(regexp = "[A-Za-z0-9][A-Za-z0-9_-]{0,23}") String farmerNumber,
    @Size(max = 250) @Pattern(regexp = InputRules.NOTE) String address
) {}
