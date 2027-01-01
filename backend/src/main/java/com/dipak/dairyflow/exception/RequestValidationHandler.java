package com.dipak.dairyflow.exception;

import com.dipak.dairyflow.controller.DairyController;
import com.dipak.dairyflow.controller.FarmerController;
import com.dipak.dairyflow.controller.RateChartController;
import java.util.Map;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(assignableTypes = {
    DairyController.class, FarmerController.class, RateChartController.class
})
public class RequestValidationHandler {
    @ExceptionHandler(MethodArgumentNotValidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Map<String, String> invalidField(MethodArgumentNotValidException ex) {
        var field = ex.getBindingResult().getFieldError();
        if (field == null) return Map.of("message", "Check the required fields.");
        String message = switch (field.getField()) {
            case "name" -> "Enter a valid name.";
            case "village" -> "Enter a valid village.";
            case "farmerNumber" -> "Start the farmer ID with a letter or digit. Use up to 24 letters, digits, hyphens or underscores.";
            case "mobile" -> "Enter exactly 10 digits for the mobile number.";
            default -> field.getField() + " " + field.getDefaultMessage();
        };
        return Map.of("message", message);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Map<String, String> invalidRequest() {
        return Map.of("message", "Check the input formats and dates.");
    }

    @ExceptionHandler(DuplicateKeyException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    public Map<String, String> duplicate() {
        return Map.of("message", "This mobile number, chart version or request already exists");
    }
}
