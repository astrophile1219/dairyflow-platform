package com.dipak.dairyflow.controller;

import com.dipak.dairyflow.dto.request.SmsSettingsRequest;
import com.dipak.dairyflow.dto.response.SmsSettingsResponse;
import com.dipak.dairyflow.service.SmsRoutingService;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/dairy/admin/sms")
public class SmsSettingsController {
    private final SmsRoutingService routes;

    SmsSettingsController(SmsRoutingService routes) {
        this.routes = routes;
    }

    @GetMapping
    SmsSettingsResponse settings() {
        return routes.view();
    }

    @PostMapping("/test")
    Map<String, List<String>> test(@RequestBody SmsSettingsRequest input) {
        return Map.of("devices", routes.test(input));
    }

    @PutMapping
    SmsSettingsResponse save(@RequestBody SmsSettingsRequest input, Principal actor) {
        // Verify the device before taking a database lock. A test never submits SMS.
        var devices = routes.test(input);
        return routes.save(input, actor.getName(), devices);
    }
}
