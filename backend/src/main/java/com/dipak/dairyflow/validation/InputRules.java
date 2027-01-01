package com.dipak.dairyflow.validation;

public final class InputRules {
    private InputRules() {}

    public static final String SENDER = "[0-9]{10}|[+][1-9][0-9]{7,14}";

    public static final String PERSON = "(?=.*\\p{L})[\\p{L}\\p{M}\\p{Zs}\\u200C\\u200D.'’\\-]+";
    public static final String PLACE = "(?=.*\\p{L})[\\p{L}\\p{M}\\p{N}\\p{Zs}\\u200C\\u200D.'’(),/&\\-]+";
    public static final String NOTE = "[^\\p{Cc}\\p{Zl}\\p{Zp}]*";
    public static final String EMAIL = "[^\\s@]+@[^\\s@]+\\.[^\\s@]+";
}
