package com.dipak.authapp.dairy;

import com.dipak.authapp.dairy.history.HistoryRepository;
import java.time.LocalDate;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.Map;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/dairy")
public class DairyController {
    private final DairyService dairy;
    private final HistoryRepository history;
    private final LedgerAdjustments adjustments;
    private final DairyAudit audit;
    private final ChartDrafts drafts;
    private final CentreSettings settings;
    private final SmsReceipts receipts;

    public DairyController(DairyService dairy, LedgerAdjustments adjustments, DairyAudit audit, ChartDrafts drafts,
                           CentreSettings settings, HistoryRepository history, SmsReceipts receipts) {
        this.receipts = receipts;
        this.history = history;
        this.dairy = dairy;
        this.adjustments = adjustments;
        this.audit = audit;
        this.drafts = drafts;
        this.settings = settings;
    }

    @GetMapping("/workspace")
    public Map<String, Object> workspace(Authentication user) {
        return dairy.workspace(user.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN")), user.getName());
    }

    @GetMapping("/collections")
    public Map<String, Object> collections(@RequestParam(required = false) Long farmer,
            @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to,
            @RequestParam(defaultValue = "Both") String milk, @RequestParam(defaultValue = "") String shift,
            @RequestParam(defaultValue = "") String search, @RequestParam(defaultValue = "Newest") String sort,
            @RequestParam(defaultValue = "1") int page) {
        return history.collections(farmer, from, to, milk, shift, search, sort, page);
    }

    @GetMapping("/farmers/{id}/statement")
    public Map<String, Object> farmerStatement(@PathVariable long id,
            @RequestParam(required = false) LocalDate from, @RequestParam(required = false) LocalDate to) {
        return history.statement(id, from, to);
    }

    @GetMapping("/farmers/{id}/history")
    public Map<String,Object> farmerHistory(@PathVariable long id) {
        return history.farmer(id);
    }

    @GetMapping("/admin/audit")
    public java.util.List<Map<String, Object>> audit() {
        return audit.recent();
    }

    @PutMapping("/admin/settings")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void settings(@Valid @RequestBody CentreSettings.Settings input, Principal user) {
        settings.save(input, user.getName());
    }

    @GetMapping("/admin/drafts")
    public java.util.List<Map<String, Object>> drafts() {
        return drafts.list();
    }

    @PutMapping("/admin/drafts")
    public Map<String, Long> saveDraft(@Valid @RequestBody ChartDrafts.Draft draft, Principal user) {
        return Map.of("revision", drafts.save(draft, user.getName()));
    }

    @PostMapping("/farmers")
    public Map<String, Long> createFarmer(@Valid @RequestBody DairyRequests.Farmer farmer) {
        return Map.of("id", dairy.farmer(null, farmer));
    }

    @PutMapping("/admin/farmers/{id}")
    public Map<String, Long> updateFarmer(@PathVariable long id, @Valid @RequestBody DairyRequests.Farmer farmer) {
        return Map.of("id", dairy.farmer(id, farmer));
    }

    @DeleteMapping("/admin/farmers/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteFarmer(@PathVariable long id) {
        dairy.deleteFarmer(id);
    }

    @PostMapping("/collections")
    public Map<String, Long> collect(@Valid @RequestBody DairyRequests.Collection collection, Principal user) {
        return Map.of("id", dairy.collect(collection, user.getName()));
    }

    @PostMapping({"/payments", "/admin/payments"})
    public Map<String, Long> pay(@Valid @RequestBody DairyRequests.Payment payment, Principal user) {
        return Map.of("id", dairy.pay(payment, user.getName()));
    }

    @PostMapping("/admin/pricing")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void pricing(@Valid @RequestBody DairyRequests.Pricing pricing, Principal user) {
        dairy.publishPricing(pricing, user.getName());
    }

    @PostMapping("/admin/charts")
    public Map<String, Long> chart(@Valid @RequestBody DairyRequests.Chart chart,
                                   @RequestParam(required = false) Long draftRevision, Principal user) {
        return Map.of("id", dairy.chart(chart, user.getName(), draftRevision));
    }

    @PostMapping("/admin/adjustments")
    public Map<String, Long> adjust(@Valid @RequestBody DairyRequests.Adjustment entry, Principal user) {
        return Map.of("id", adjustments.post(entry, user.getName()));
    }

    @PostMapping("/notifications/{id}/check")
    public Map<String, String> check(@PathVariable long id, Authentication user) {
        boolean admin = user.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
        return Map.of("message", dairy.checkReceipt(id, admin));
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
    public java.util.List<Map<String, Object>> smsHistory(@PathVariable long id,
            @RequestParam(defaultValue="9223372036854775807") long before) {
        return receipts.history(id, before);
    }

    @PostMapping("/notifications/{id}/resolve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @org.springframework.transaction.annotation.Transactional
    public void resolve(@PathVariable long id, Principal actor) {
        receipts.resolve(id);
        audit.record(actor.getName(), "Resolved receipt", id);
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<?> error(ResponseStatusException ex) {
        return ResponseEntity.status(ex.getStatusCode()).body(Map.of("message", ex.getReason()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    Map<String, String> invalidField(MethodArgumentNotValidException ex) {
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
    Map<String, String> invalidRequest() {
        return Map.of("message", "Check the input formats and dates.");
    }

    @ExceptionHandler(DuplicateKeyException.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    Map<String, String> duplicate() {
        return Map.of("message", "This mobile number, chart version or request already exists");
    }
}
