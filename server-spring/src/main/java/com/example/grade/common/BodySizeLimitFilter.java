package com.example.grade.common;

import jakarta.servlet.Filter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletRequest;
import jakarta.servlet.ServletResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;

import java.io.IOException;

/**
 * 请求体 1MB 上限：复刻 Node 版 express.json({limit:'1mb'}) 的对外表现——
 * 超限同样落入统一错误信封（STORAGE / 500），不暴露框架层差异。
 */
@Component
public class BodySizeLimitFilter implements Filter {

    private static final long MAX_BYTES = 1024 * 1024;

    @Override
    public void doFilter(ServletRequest request, ServletResponse response, FilterChain chain)
            throws IOException, ServletException {
        if (request instanceof HttpServletRequest req && req.getContentLengthLong() > MAX_BYTES) {
            HttpServletResponse res = (HttpServletResponse) response;
            res.setStatus(500);
            res.setContentType("application/json;charset=UTF-8");
            res.getWriter().write(
                    "{\"ok\":false,\"code\":\"STORAGE\",\"message\":\"服务器内部错误，请稍后重试\",\"details\":null}");
            return;
        }
        chain.doFilter(request, response);
    }
}
