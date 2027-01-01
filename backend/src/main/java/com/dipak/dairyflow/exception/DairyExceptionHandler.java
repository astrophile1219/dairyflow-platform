package com.dipak.dairyflow.exception;

import com.dipak.dairyflow.controller.DairyController;
import com.dipak.dairyflow.controller.FarmerController;
import com.dipak.dairyflow.controller.RateChartController;
import com.dipak.dairyflow.controller.SmsSettingsController;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice(assignableTypes = {
    DairyController.class, FarmerController.class, RateChartController.class, SmsSettingsController.class
})
public class DairyExceptionHandler {
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> applicationError(ResponseStatusException ex) {
        return ResponseEntity.status(ex.getStatusCode()).body(Map.of("message", ex.getReason()));
    }
}
