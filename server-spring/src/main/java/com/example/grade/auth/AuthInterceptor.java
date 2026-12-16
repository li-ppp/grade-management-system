package com.example.grade.auth;

import com.example.grade.common.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * 登录态拦截器（等价 Node 版 requireAuth / requireRole）。
 * 解析 Authorization 头 → request attribute "user"，controller 用 @RequestAttribute 取。
 */
@Component
public class AuthInterceptor implements HandlerInterceptor {

    public static final String USER_ATTR = "user";

    private final JwtService jwtService;

    public AuthInterceptor(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        String raw = request.getHeader("Authorization");
        String token = (raw != null && raw.startsWith("Bearer ")) ? raw.substring(7) : null;

        if (token == null || token.isBlank()) {
            throw new ApiException("UNAUTHORIZED", "请先登录");
        }

        UserPrincipal user = jwtService.parse(token);
        request.setAttribute(USER_ATTR, user);

        // 角色注解检查：仅在 handler 是 controller 方法时生效
        if (handler instanceof HandlerMethod handlerMethod) {
            RequireRole required = handlerMethod.getMethodAnnotation(RequireRole.class);
            if (required != null && !required.value().equals(user.getRole())) {
                throw new ApiException("FORBIDDEN", "无权访问该功能");
            }
        }
        return true;
    }
}
