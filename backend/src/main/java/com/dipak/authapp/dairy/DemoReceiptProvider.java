package com.dipak.authapp.dairy;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("demo & !prod")
class DemoReceiptProvider implements ReceiptProvider {
    private final boolean fail;

    DemoReceiptProvider(@Value("${dairy.mock.fail:false}") boolean fail) {
        this.fail = fail;
    }

    @Override
    public String dispatch(long receiptId, String channel, String message) {
        if (fail) {
            throw new IllegalStateException("Simulated provider failure");
        }
        return "demo-" + channel + "-" + receiptId;
    }
}
