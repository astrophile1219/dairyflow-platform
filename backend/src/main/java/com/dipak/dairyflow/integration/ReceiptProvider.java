package com.dipak.dairyflow.integration;

public interface ReceiptProvider {
    String dispatch(long receiptId, String channel, String message);
}
