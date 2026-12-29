package com.dipak.authapp.dairy;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/dairy/admin/sms")
class SmsSettingsController {
    private final SmsRouting routes;

    SmsSettingsController(SmsRouting routes) {
        this.routes = routes;
    }

    @GetMapping
    SmsRouting.View settings() {
        return routes.view();
    }

    @PostMapping("/test")
    Map<String, List<String>> test(@RequestBody SmsRouting.Input input) {
        return Map.of("devices", routes.test(input));
    }

    @PutMapping
    SmsRouting.View save(@RequestBody SmsRouting.Input input, Principal actor) {
        // Verify the device before taking a database lock. A test never submits SMS.
        var devices = routes.test(input);
        return routes.save(input, actor.getName(), devices);
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<Map<String, String>> error(ResponseStatusException ex) {
        return ResponseEntity.status(ex.getStatusCode()).body(Map.of("message", ex.getReason()));
    }
}
