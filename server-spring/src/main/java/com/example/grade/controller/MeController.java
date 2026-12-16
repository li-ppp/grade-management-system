package com.example.grade.controller;

import com.example.grade.auth.AuthInterceptor;
import com.example.grade.auth.RequireRole;
import com.example.grade.auth.UserPrincipal;
import com.example.grade.common.ApiResult;
import com.example.grade.service.MeService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RestController;

/** 学生本人数据：整模块学生限定（INV-08 入口防线）。 */
@RestController
public class MeController {

    private final MeService meService;

    public MeController(MeService meService) {
        this.meService = meService;
    }

    @GetMapping("/api/me/scores")
    @RequireRole("student")
    public ApiResult scores(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user) {
        return meService.scores(user.getUid());
    }
}