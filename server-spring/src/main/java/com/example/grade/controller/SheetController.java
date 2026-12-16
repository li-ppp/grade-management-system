package com.example.grade.controller;

import com.example.grade.auth.AuthInterceptor;
import com.example.grade.auth.RequireRole;
import com.example.grade.auth.UserPrincipal;
import com.example.grade.common.ApiResult;
import com.example.grade.common.ReqUtil;
import com.example.grade.service.SheetService;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/** 成绩单：整模块教师限定；导出是文件流，错误仍走 JSON 信封。 */
@RestController
public class SheetController {

    private final SheetService sheetService;

    public SheetController(SheetService sheetService) {
        this.sheetService = sheetService;
    }

    @GetMapping("/api/courses/{id}/sheet")
    @RequireRole("teacher")
    public ApiResult view(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                          @PathVariable("id") String id, @RequestParam Map<String, String> params) {
        return sheetService.view(id, user.getUid(), params);
    }

    @PutMapping("/api/courses/{id}/sheet")
    @RequireRole("teacher")
    public ApiResult save(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                          @PathVariable("id") String id, @RequestParam Map<String, String> params,
                          @RequestBody(required = false) Map<String, Object> body) {
        return sheetService.save(id, user.getUid(), params, body);
    }

    @PostMapping("/api/courses/{id}/sheet/confirm")
    @RequireRole("teacher")
    public ApiResult confirm(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                             @PathVariable("id") String id, @RequestParam Map<String, String> params,
                             @RequestBody(required = false) Map<String, Object> body) {
        return sheetService.confirm(id, user.getUid(), params, body);
    }

    @GetMapping("/api/courses/{id}/sheet/export")
    @RequireRole("teacher")
    public void export(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                       @PathVariable("id") String id, @RequestParam Map<String, String> params,
                       HttpServletResponse resp) throws IOException {
        SheetService.ExportPayload payload = sheetService.export(id, user.getUid(), params);
        resp.setHeader("Content-Type", "text/csv; charset=utf-8");
        resp.setHeader("Content-Disposition",
                "attachment; filename*=UTF-8''" + ReqUtil.encodeURIComponent(payload.filename()));
        resp.getOutputStream().write(payload.csv().getBytes(StandardCharsets.UTF_8));
    }
}