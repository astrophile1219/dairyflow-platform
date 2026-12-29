package com.dipak.authapp.dairy;

import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

final class ReceiptMessage {
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);
    private static final String RULE = "-".repeat(28);

    private ReceiptMessage() {}

    private record Labels(String shift, String time, String type, String quantity, String quality,
                          String rate, String amount, String balance, String morning, String evening,
                          String cow, String buffalo) {}

    private static final Labels EN = new Labels("Shift", "Time", "Milk Type", "Quantity", "Fat / SNF",
        "Rate / Litre", "Amount Earned", "Total Balance", "Morning", "Evening", "Cow", "Buffalo");
    private static final Labels MR = new Labels("पाळी", "वेळ", "दुधाचा प्रकार", "प्रमाण", "फॅट / SNF",
        "दर / लिटर", "मिळालेली रक्कम", "एकूण बाकी", "सकाळ", "संध्याकाळ", "गाय", "म्हैस");
    private static final Labels KN = new Labels("ಪಾಳಿ", "ಸಮಯ", "ಹಾಲಿನ ಪ್ರಕಾರ", "ಪ್ರಮಾಣ", "ಕೊಬ್ಬು / SNF",
        "ದರ / ಲೀಟರ್", "ಗಳಿಸಿದ ಮೊತ್ತ", "ಒಟ್ಟು ಬಾಕಿ", "ಬೆಳಗ್ಗೆ", "ಸಂಜೆ", "ಹಸು", "ಎಮ್ಮೆ");

    static String render(String centre, String administrator, DairyRequests.Collection delivery,
                         String language, BigDecimal price, BigDecimal amount, BigDecimal balance) {
        Labels labels = switch (language) {
            case "mr-IN" -> MR;
            case "kn-IN" -> KN;
            default -> EN;
        };
        var symbols = DecimalFormatSymbols.getInstance(Locale.ROOT);
        var percent = new DecimalFormat("0.0#", symbols);
        var money = new DecimalFormat("#,##0.00", symbols);
        return String.join("\n",
            centre.strip(),
            RULE,
            row(labels.shift(), "Morning".equals(delivery.shift()) ? labels.morning() : labels.evening()),
            row(labels.time(), TIME.format(delivery.occurredAt())),
            row(labels.type(), "Cow".equals(delivery.milkType()) ? labels.cow() : labels.buffalo()),
            row(labels.quantity(), delivery.litres().stripTrailingZeros().toPlainString() + " L"),
            row(labels.quality(), percent.format(delivery.fat()) + "% / " + percent.format(delivery.snf()) + "%"),
            row(labels.rate(), "₹" + money.format(price)),
            RULE,
            row(labels.amount(), "₹" + money.format(amount)),
            row(labels.balance(), "₹" + money.format(balance)),
            RULE,
            "Regards,",
            administrator.strip());
    }

    private static String row(String label, String value) {
        return "%-15s: %s".formatted(label, value);
    }
}
