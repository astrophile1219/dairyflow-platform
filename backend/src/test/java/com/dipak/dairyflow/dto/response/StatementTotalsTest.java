package com.dipak.dairyflow.dto.response;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class StatementTotalsTest {
    @Test
    void netsReversedCollectionsAndPaymentsButKeepsEarlierCorrections() {
        var totals = StatementTotals.calculate(new BigDecimal("80.00"), List.of(
            Map.of("id", 2, "kind", "Collection", "amount", new BigDecimal("40.15"), "litres", new BigDecimal("1.125")),
            Map.of("id", 3, "kind", "Collection", "amount", new BigDecimal("32.50"), "litres", BigDecimal.ONE),
            Map.of("id", 4, "kind", "Payment", "amount", new BigDecimal("-5.00")),
            Map.of("id", 5, "kind", "Payment", "amount", new BigDecimal("-7.15")),
            Map.of("id", 6, "kind", "Reversal", "amount", new BigDecimal("-32.50"), "reverses_id", 3),
            Map.of("id", 7, "kind", "Reversal", "amount", new BigDecimal("5.00"), "reverses_id", 4),
            Map.of("id", 8, "kind", "Reversal", "amount", new BigDecimal("-80.00"), "reverses_id", 1),
            Map.of("id", 9, "kind", "Adjustment", "amount", new BigDecimal("-2.25"))
        ));
        assertEquals(1, totals.collections());
        assertEquals(new BigDecimal("1.125"), totals.litres());
        assertEquals(new BigDecimal("40.15"), totals.earnings());
        assertEquals(new BigDecimal("7.15"), totals.payments());
        assertEquals(new BigDecimal("-82.25"), totals.adjustments());
        assertEquals(new BigDecimal("30.75"), totals.closing());
    }

    @Test
    void emptyPeriodKeepsOpeningBalance() {
        var opening = new BigDecimal("7.55");
        assertEquals(opening, StatementTotals.calculate(opening, List.of()).closing());
    }
}
