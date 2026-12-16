package com.example.grade.controller;

import com.example.grade.auth.AuthInterceptor;
import com.example.grade.auth.UserPrincipal;
import com.example.grade.common.ApiResult;
import com.example.grade.dto.LoginRequest;
import com.example.grade.dto.LoginResponse;
import com.example.grade.dto.MeResponse;
import com.example.grade.service.AuthService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 认证与会话（S01a / S01b / S02 / S24）。controller 只管收发，
 * 校验与业务判定全在 service 层（等价 Node 版「业务校验集中在路由内写库之前」的分工）。
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public ApiResult login(@RequestBody(required = false) LoginRequest request) {
        LoginResponse data = authService.login(request);
        return ApiResult.ok(data, "登录成功");
    }

    @GetMapping("/me")
    public ApiResult me(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user) {
        return ApiResult.ok(new MeResponse(authService.me(user.getUid())), "操作成功");
    }

    @PostMapping("/logout")
    public ApiResult logout() {
        // JWT 无状态：服务端不维护黑名单，由前端丢弃 token 完成退出
        return ApiResult.ok(null, "已退出登录");
    }

    @PutMapping("/password")
    public ApiResult changePassword(@RequestAttribute(AuthInterceptor.USER_ATTR) UserPrincipal user,
                                    @RequestBody(required = false) LoginRequest request) {
        authService.changePassword(user.getUid(), request);
        return ApiResult.ok(null, "密码已更新，下次登录请使用新口令");
    }
}
