package com.dipak.authapp.dairy;

public interface ReceiptProvider {
    String dispatch(long receiptId, String channel, String message);
}
