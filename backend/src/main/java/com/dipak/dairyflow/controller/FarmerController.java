package com.dipak.dairyflow.controller;

import com.dipak.dairyflow.dto.request.FarmerRequest;
import com.dipak.dairyflow.repository.HistoryRepository;
import com.dipak.dairyflow.service.FarmerService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/dairy")
@RequiredArgsConstructor
public class FarmerController {
    private final HistoryRepository history;
    private final FarmerService farmers;

    @GetMapping("/farmers/{id}/statement")
    public Map<String, Object> farmerStatement(@PathVariable long id,
            @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to) {
        return history.statement(id, from, to);
    }

    @GetMapping("/farmers/{id}/history")
    public Map<String, Object> farmerHistory(@PathVariable long id) {
        return history.farmer(id);
    }

    @PostMapping("/farmers")
    public Map<String, Long> createFarmer(@Valid @RequestBody FarmerRequest farmer) {
        return Map.of("id", farmers.save(null, farmer));
    }

    @PutMapping("/admin/farmers/{id}")
    public Map<String, Long> updateFarmer(@PathVariable long id, @Valid @RequestBody FarmerRequest farmer) {
        return Map.of("id", farmers.save(id, farmer));
    }

    @DeleteMapping("/admin/farmers/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteFarmer(@PathVariable long id) {
        farmers.deleteFarmer(id);
    }
}
