package com.dipak.dairyflow.dto.request;

public record SmsSettingsRequest(
    String mode,
    String username,
    String password,
    String device,
    int sim,
    long revision,
    String url
) {
    @Override public String toString() { return "[protected SMSGate input]"; }
}
