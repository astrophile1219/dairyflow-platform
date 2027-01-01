package com.dipak.dairyflow.util;

import com.dipak.dairyflow.dto.request.RateFormulaRequest;
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public final class MilkPricing {
    private MilkPricing() {}

    public static BigDecimal unitPrice(RateFormulaRequest formula, BigDecimal fat, BigDecimal snf) {
        // Steps are rupees per 0.1 percentage point. Round only after combining both adjustments.
        BigDecimal price = formula.basePrice()
            .add(fat.subtract(formula.baseFat()).movePointRight(1).multiply(formula.fatStep()))
            .add(snf.subtract(formula.baseSnf()).movePointRight(1).multiply(formula.snfStep()))
            .setScale(2, RoundingMode.HALF_UP);
        if (price.signum() <= 0 || price.precision() > 8) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                "Calculated rate must be between ₹0.01 and ₹999999.99 per litre. Check the readings and formula.");
        }
        return price;
    }
}
