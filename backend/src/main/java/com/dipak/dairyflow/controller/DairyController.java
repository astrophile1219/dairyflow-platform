package com.dipak.dairyflow.controller;

import com.dipak.dairyflow.dto.request.AdjustmentRequest;
import com.dipak.dairyflow.dto.request.CentreSettingsRequest;
import com.dipak.dairyflow.dto.request.CollectionRequest;
import com.dipak.dairyflow.dto.request.PaymentRequest;
import com.dipak.dairyflow.repository.AuditRepository;
import com.dipak.dairyflow.repository.HistoryRepository;
import com.dipak.dairyflow.service.CentreSettingsService;
import com.dipak.dairyflow.service.DairyService;
import com.dipak.dairyflow.service.LedgerAdjustmentService;
import com.dipak.dairyflow.service.SmsReceiptService;
import jakarta.validation.Valid;
import java.security.Principal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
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
public class DairyController {
    private final DairyService dairy;
    private final HistoryRepository history;
    private final LedgerAdjustmentService adjustments;
    private final AuditRepository audit;
    private final CentreSettingsService settings;
    private final SmsReceiptService receipts;

    private static boolean isAdmin(Authentication user) {
        return user.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }

    @GetMapping("/workspace")
    public Map<String, Object> workspace(Authentication user) {
        return dairy.workspace(isAdmin(user), user.getName());
    }

    @GetMapping("/collections")
    public Map<String, Object> collections(@RequestParam(required = false) Long farmer,
            @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to,
            @RequestParam(defaultValue = "Both") String milk, @RequestParam(defaultValue = "") String shift,
            @RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "Newest") String sort,
            @RequestParam(defaultValue = "1") int page) {
        return history.collections(farmer, from, to, milk, shift, search, sort, page);
    }

    @GetMapping("/admin/audit")
    public List<Map<String, Object>> audit() {
        return audit.recent();
    }

    @PutMapping("/admin/settings")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void settings(@Valid @RequestBody CentreSettingsRequest input, Principal user) {
        settings.save(input, user.getName());
    }

    @PostMapping("/collections")
    public Map<String, Long> collect(@Valid @RequestBody CollectionRequest collection, Principal user) {
        return Map.of("id", dairy.collect(collection, user.getName()));
    }

    @PostMapping({"/payments", "/admin/payments"})
    public Map<String, Long> pay(@Valid @RequestBody PaymentRequest payment, Principal user) {
        return Map.of("id", dairy.pay(payment, user.getName()));
    }

    @PostMapping("/admin/adjustments")
    public Map<String, Long> adjust(@Valid @RequestBody AdjustmentRequest entry, Principal user) {
        return Map.of("id", adjustments.post(entry, user.getName()));
    }

    @PostMapping("/notifications/{id}/check")
    public Map<String, String> check(@PathVariable long id, Authentication user) {
        return Map.of("message", receipts.check(id, isAdmin(user)));
    }

    @PostMapping("/notifications/{id}/retry")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void retry(@PathVariable long id) {
        receipts.retry(id);
    }

    @PostMapping("/notifications/retry-all")
    public Map<String, Integer> retryAll() {
        return Map.of("count", receipts.retry(null));
    }

    @GetMapping("/notifications/{id}/history")
    public List<Map<String, Object>> smsHistory(@PathVariable long id,
            @RequestParam(defaultValue = "9223372036854775807") long before) {
        return receipts.history(id, before);
    }

    @PostMapping("/notifications/{id}/resolve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void resolve(@PathVariable long id, Principal actor) {
        receipts.resolve(id);
        audit.record(actor.getName(), "Resolved receipt", id);
    }
}
