package com.dipak.dairyflow.scheduler;

import com.dipak.dairyflow.service.SmsReceiptService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class SmsStatusScheduler {
    private final SmsReceiptService receipts;

    SmsStatusScheduler(SmsReceiptService receipts) {
        this.receipts = receipts;
    }

    @Scheduled(fixedDelay = 30000, initialDelay = 15000)
    public void trackDeliveryStatus() {
        receipts.track();
    }
}
