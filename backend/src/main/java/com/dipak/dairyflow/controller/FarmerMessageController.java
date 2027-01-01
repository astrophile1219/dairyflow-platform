package com.dipak.dairyflow.controller;

import com.dipak.dairyflow.dto.request.FarmerMessageRequest;
import com.dipak.dairyflow.service.FarmerMessageService;
import jakarta.validation.Valid;
import java.security.Principal;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/dairy/farmers/{id}/messages")
public class FarmerMessageController {
    private final FarmerMessageService messages;

    public FarmerMessageController(FarmerMessageService messages) {
        this.messages = messages;
    }

    @GetMapping
    public Map<String, Object> options(@PathVariable long id) {
        return messages.options(id);
    }

    @PostMapping
    public Map<String, String> send(@PathVariable long id, @Valid @RequestBody FarmerMessageRequest request,
                                    Principal user) {
        return messages.send(id, request, user.getName());
    }
}
