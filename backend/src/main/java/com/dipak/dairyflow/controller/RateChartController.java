package com.dipak.dairyflow.controller;

import com.dipak.dairyflow.dto.request.ChartDraftRequest;
import com.dipak.dairyflow.dto.request.PricingRequest;
import com.dipak.dairyflow.dto.request.RateChartRequest;
import com.dipak.dairyflow.service.ChartDraftService;
import com.dipak.dairyflow.service.RateChartService;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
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
public class RateChartController {
    private final ChartDraftService drafts;
    private final RateChartService rateCharts;

    @GetMapping("/admin/drafts")
    public List<Map<String, Object>> drafts() {
        return drafts.list();
    }

    @PutMapping("/admin/drafts")
    public Map<String, Long> saveDraft(@Valid @RequestBody ChartDraftRequest draft, Principal user) {
        return Map.of("revision", drafts.save(draft, user.getName()));
    }

    @PostMapping("/admin/pricing")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pricing(@Valid @RequestBody PricingRequest pricing, Principal user) {
        rateCharts.publishPricing(pricing, user.getName());
    }

    @PostMapping("/admin/charts")
    public Map<String, Long> chart(@Valid @RequestBody RateChartRequest chart,
                                   @RequestParam(required = false) Long draftRevision, Principal user) {
        return Map.of("id", rateCharts.publish(chart, user.getName(), draftRevision));
    }
}
