package com.dipak.dairyflow.security;

import java.util.LinkedHashMap;
import org.springframework.stereotype.Component;

@Component
public class LoginThrottle {
    private static final int REQUEST_LIMIT = 20;
    private static final int SOURCE_LIMIT = 4096;
    private static final long WINDOW_MS = 60_000;
    private final LinkedHashMap<String, Window> sources = new LinkedHashMap<>(16, 0.75f, true);

    public synchronized long retryAfterSeconds(String source) {
        long now = System.currentTimeMillis();
        Window window = sources.get(source);
        if (window == null || now >= window.expiresAt()) {
            if (window == null && sources.size() >= SOURCE_LIMIT) {
                sources.pollFirstEntry();
            }
            sources.put(source, new Window(now + WINDOW_MS, 1));
            return 0;
        }
        if (window.count() >= REQUEST_LIMIT) {
            return (window.expiresAt() - now + 999) / 1000;
        }
        sources.put(source, new Window(window.expiresAt(), window.count() + 1));
        return 0;
    }

    private record Window(long expiresAt, int count) {}
}
