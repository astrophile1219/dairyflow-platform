package com.dipak.dairyflow.dto.response;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

public record StatementTotals(BigDecimal opening, int collections, BigDecimal litres,
        BigDecimal earnings, BigDecimal payments, BigDecimal adjustments, BigDecimal closing) {

    public static StatementTotals calculate(BigDecimal opening, List<Map<String, Object>> entries) {
        Set<Object> reversed = new HashSet<>();
        for (var entry : entries) {
            if (entry.get("reverses_id") != null) reversed.add(entry.get("reverses_id"));
        }

        int count = 0;
        BigDecimal litres = BigDecimal.ZERO;
        BigDecimal earnings = BigDecimal.ZERO;
        BigDecimal payments = BigDecimal.ZERO;
        BigDecimal closing = opening;
        for (var entry : entries) {
            var amount = (BigDecimal) entry.get("amount");
            closing = closing.add(amount);
            if (reversed.contains(entry.get("id"))) continue;
            if ("Collection".equals(entry.get("kind"))) {
                count++;
                litres = litres.add((BigDecimal) entry.get("litres"));
                earnings = earnings.add(amount);
            } else if ("Payment".equals(entry.get("kind"))) {
                payments = payments.subtract(amount);
            }
        }
        // Both sides of an in-period reversal net to zero. A reversal of an
        // earlier entry changes the carried balance as a period adjustment.
        BigDecimal adjustments = closing.subtract(opening).subtract(earnings).add(payments);
        return new StatementTotals(opening, count, litres, earnings, payments, adjustments, closing);
    }
}
