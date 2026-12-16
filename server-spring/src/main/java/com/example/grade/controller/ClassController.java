package com.example.grade.controller;

import com.example.grade.auth.AuthInterceptor;
import com.example.grade.auth.RequireRole;
import com.example.grade.auth.UserPrincipal;
import com.example.grade.common.ApiResult;
import com.example.grade.service.ClassService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** classes：班级目录，整模块教师限定。 */
@RestController
@RequestMapping("/api/classes")
public class ClassController {

    private final ClassService classService;

    public ClassController(ClassService classService) {
        this.classService = classService;
    }

    @GetMapping
    @RequireRole("teacher")
    public ApiResult list(@RequestParam Map<String, String> params) {
        return classService.list(params.get("keyword"));
    }

    @PostMapping
    @RequireRole("teacher")
    public ApiResult create(@RequestBody(required = false) Map<String, Object> body) {
        return classService.create(body);
    }

    @PatchMapping("/{id}")
    @RequireRole("teacher")
    public ApiResult rename(@PathVariable("id") String id,
                            @RequestBody(required = false) Map<String, Object> body) {
        return classService.rename(id, body);
    }

    @DeleteMapping("/{id}")
    @RequireRole("teacher")
    public ApiResult delete(@PathVariable("id") String id) {
        return classService.delete(id);
    }
}