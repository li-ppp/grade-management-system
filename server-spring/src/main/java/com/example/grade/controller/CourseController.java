package com.example.grade.controller;

import com.example.grade.auth.AuthInterceptor;
import com.example.grade.auth.RequireRole;
import com.example.grade.auth.UserPrincipal;
import com.example.grade.common.ApiResult;
import com.example.grade.service.ClassService;
import com.example.grade.service.CourseService;
import com.example.grade.service.MemberService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** courses + members：整模块教师限定（S10-AC-04 / INV-07 入口防线）。 */
@RestController
public class CourseController {

    private final CourseService courseService;
    private final MemberService memberService;

    public CourseController(CourseService courseService, MemberService memberService) {
        this.courseService = courseService;
        this.memberService = memberService;
    }

    @GetMapping("/api/courses")
    @RequireRole("teacher")
    public ApiResult list(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user) {
        return courseService.list(user.getUid());
    }

    @PostMapping("/api/courses")
    @RequireRole("teacher")
    public ApiResult create(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                            @RequestBody(required = false) Map<String, Object> body) {
        return courseService.create(user.getUid(), body);
    }

    @GetMapping("/api/courses/{id}")
    @RequireRole("teacher")
    public ApiResult detail(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                            @PathVariable("id") String id) {
        return courseService.detail(user.getUid(), id);
    }

    @DeleteMapping("/api/courses/{id}")
    @RequireRole("teacher")
    public ApiResult delete(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                            @PathVariable("id") String id) {
        return courseService.delete(user.getUid(), id);
    }

    @GetMapping("/api/courses/{id}/stats")
    @RequireRole("teacher")
    public ApiResult stats(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                           @PathVariable("id") String id) {
        return courseService.stats(user.getUid(), id);
    }

    @GetMapping("/api/courses/{id}/members")
    @RequireRole("teacher")
    public ApiResult members(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                             @PathVariable("id") String id, @RequestParam Map<String, String> params) {
        return memberService.list(id, user.getUid(), params);
    }

    @PostMapping("/api/courses/{id}/members/batch")
    @RequireRole("teacher")
    public ApiResult membersBatch(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                                  @PathVariable("id") String id,
                                  @RequestBody(required = false) Map<String, Object> body) {
        return memberService.batch(id, user.getUid(), body);
    }

    @PostMapping("/api/courses/{id}/members")
    @RequireRole("teacher")
    public ApiResult membersAdd(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                                @PathVariable("id") String id,
                                @RequestBody(required = false) Map<String, Object> body) {
        return memberService.add(id, user.getUid(), body);
    }

    @DeleteMapping("/api/courses/{id}/members/{enrollmentId}")
    @RequireRole("teacher")
    public ApiResult membersRemove(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                                   @PathVariable("id") String id,
                                   @PathVariable("enrollmentId") String enrollmentId) {
        return memberService.remove(id, user.getUid(), enrollmentId);
    }
}