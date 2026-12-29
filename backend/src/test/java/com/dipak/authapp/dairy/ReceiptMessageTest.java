package com.dipak.authapp.dairy;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ReceiptMessageTest {
    private String render(String language, boolean legacy) {
        var delivery = new DairyRequests.Collection(UUID.randomUUID(), 1L,
            LocalDateTime.of(2026, 12, 20, legacy ? 8 : 18, 45),
            legacy ? "Buffalo" : "Cow", legacy ? "Morning" : "Evening",
            new BigDecimal("10.000"), new BigDecimal("5.00"), new BigDecimal("8.80"),
            1L, "SMS", "Private note", "operator", legacy ? new BigDecimal("10.311") : null);
        return ReceiptMessage.render("Example Dairy", "Test Manager", delivery, language,
            new BigDecimal("50.51"), new BigDecimal("505.10"), new BigDecimal("2344.59"));
    }

    @Test
    void formatsTheSavedCollectionWithTheCentreAndAdministrator() {
        assertEquals("""
            Example Dairy
            ----------------------------
            Shift          : Evening
            Time           : 6:45 PM
            Milk Type      : Cow
            Quantity       : 10 L
            Fat / SNF      : 5.0% / 8.8%
            Rate / Litre   : ₹50.51
            ----------------------------
            Amount Earned  : ₹505.10
            Total Balance  : ₹2,344.59
            ----------------------------
            Regards,
            Test Manager""", render("en-IN", false));
    }

    @Test
    void keepsLanguageAndOmitsOldWeightAndPrivateInformation() {
        for (String language : new String[]{"en-IN", "mr-IN", "kn-IN"}) {
            var sms = render(language, true);
            assertTrue(sms.contains("8:45 AM"));
            assertTrue(sms.contains("5.0% / 8.8%"));
            assertTrue(sms.endsWith("Regards,\nTest Manager"));
            for (String omitted : new String[]{"DF-", "kg", "10.311", "operator", "Private note"}) {
                assertFalse(sms.contains(omitted));
            }
        }
        assertTrue(render("en-IN", true).contains("Buffalo"));
        assertTrue(render("mr-IN", true).contains("म्हैस"));
        assertTrue(render("kn-IN", true).contains("ಎಮ್ಮೆ"));
    }
}
