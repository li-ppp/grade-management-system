package com.example.grade.controller;

import com.example.grade.auth.AuthInterceptor;
import com.example.grade.auth.RequireRole;
import com.example.grade.common.ApiResult;
import com.example.grade.service.StudentService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** students：学生目录，整模块教师限定。 */
@RestController
@RequestMapping("/api/students")
public class StudentController {

    private final StudentService studentService;

    public StudentController(StudentService studentService) {
        this.studentService = studentService;
    }

    @GetMapping
    @RequireRole("teacher")
    public ApiResult list(@RequestParam Map<String, String> params) {
        return studentService.list(params);
    }

    @PostMapping
    @RequireRole("teacher")
    public ApiResult create(@RequestBody(required = false) Map<String, Object> body) {
        return studentService.create(body);
    }

    @PatchMapping("/{id}")
    @RequireRole("teacher")
    public ApiResult patch(@PathVariable("id") String id,
                           @RequestBody(required = false) Map<String, Object> body) {
        return studentService.patch(id, body);
    }

    @DeleteMapping("/{id}")
    @RequireRole("teacher")
    public ApiResult delete(@PathVariable("id") String id) {
        return studentService.delete(id);
    }
}