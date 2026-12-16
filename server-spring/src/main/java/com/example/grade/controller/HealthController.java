package com.example.grade.controller;

import com.example.grade.common.ApiResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Map;

/**
 * 健康检查：前端启动时可用它确认后端活着。
 * time 格式复刻 Node 版 toISOString()（恒带毫秒与 Z），保证 smoke 断言可直接复用。
 */
@RestController
public class HealthController {

    private static final DateTimeFormatter ISO_MS = DateTimeFormatter
            .ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'")
            .withZone(ZoneOffset.UTC);

    @GetMapping("/api/health")
    public ApiResult health() {
        return ApiResult.ok(Map.of("time", ISO_MS.format(Instant.now())), "服务正常");
    }
}
