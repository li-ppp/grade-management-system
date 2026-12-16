package com.example.grade.common;

import java.util.Map;

/**
 * 业务异常：controller/service 直接 throw，由 GlobalExceptionHandler 统一转响应。
 * code 与 HTTP 状态的映射完全照抄 Node 版 respond.js 的 HTTP_OF。
 */
public class ApiException extends RuntimeException {

    private static final Map<String, Integer> HTTP_OF = Map.ofEntries(
            Map.entry("OK", 200),
            Map.entry("EMPTY", 400),
            Map.entry("INVALID", 422),
            Map.entry("UNAUTHORIZED", 401),
            Map.entry("BAD_CREDENTIALS", 401),
            Map.entry("FORBIDDEN", 403),
            Map.entry("NOT_FOUND", 404),
            Map.entry("DUPLICATE", 409),
            Map.entry("CONFLICT", 409),
            Map.entry("IN_USE", 409),
            Map.entry("STORAGE", 500),
            Map.entry("NETWORK", 500)
    );

    private final String code;
    private final Object details;

    public ApiException(String code, String message) {
        this(code, message, null);
    }

    public ApiException(String code, String message, Object details) {
        super(message);
        this.code = code;
        this.details = details;
    }

    public String getCode() { return code; }

    public Object getDetails() { return details; }

    public int httpStatus() {
        return HTTP_OF.getOrDefault(code, 400);
    }
}
