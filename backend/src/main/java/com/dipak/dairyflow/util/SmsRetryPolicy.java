package com.dipak.dairyflow.util;

public final class SmsRetryPolicy {
    private SmsRetryPolicy() {}

    public static int delaySeconds(int previousAttempts) {
        return Math.min(900, 10 << Math.min(previousAttempts, 7));
    }
}
