package com.dipak.authapp.dairy;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class PricingTest {
    private BigDecimal quote(String fat, String snf, String fatStep, String snfStep) {
        var formula = new DairyRequests.Formula("Cow", new BigDecimal("4"), new BigDecimal("8"),
            new BigDecimal("40"), new BigDecimal(fatStep), new BigDecimal(snfStep));
        return DairyService.unitPrice(formula, new BigDecimal(fat), new BigDecimal(snf));
    }

    @Test
    void adjustsAboveAndBelowBase() {
        assertEquals(new BigDecimal("40.00"), quote("4", "8", "0.50", "0.20"));
        assertEquals(new BigDecimal("38.00"), quote("4", "7", "0.50", "0.20"));
        assertEquals(new BigDecimal("48.00"), quote("6", "7", "0.50", "0.20"));
        assertEquals(new BigDecimal("50.00"), quote("6", "8", "0.50", "0.20"));
        assertEquals(new BigDecimal("40.00"), quote("6", "7", "0", "0"));
    }

    @Test
    void proratesHundredthsAndRoundsTheCombinedRateHalfUp() {
        assertEquals(new BigDecimal("40.01"), quote("4.01", "8.01", "0.03", "0.02"));
        assertEquals(new BigDecimal("40.00"), quote("3.99", "7.99", "0.03", "0.02"));
    }

    @Test
    void rejectsNonPositiveAndOutOfRangePrices() {
        assertThrows(ResponseStatusException.class, () -> quote("2", "8", "2", "0"));
        assertThrows(ResponseStatusException.class, () -> quote("1", "8", "2", "0"));
        assertThrows(ResponseStatusException.class, () -> quote("99", "8", "999999.99", "0"));
    }
}
