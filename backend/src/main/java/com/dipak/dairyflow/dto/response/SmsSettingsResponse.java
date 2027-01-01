package com.dipak.dairyflow.dto.response;

public record SmsSettingsResponse(
    boolean enabled, boolean localAvailable, String mode,
    SmsGatewayProfile cloud, SmsGatewayProfile local, long revision
) {}
