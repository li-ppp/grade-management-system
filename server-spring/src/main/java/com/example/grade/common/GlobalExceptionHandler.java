package com.example.grade.common;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/**
 * 全局异常处理：等价 Node 版 errorMiddleware + notFoundMiddleware。
 * 任何响应不得出现堆栈或 password_hash；未知异常统一 STORAGE，不把细节泄露给前端。
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ApiException.class)
    public ResponseEntity<ApiResult> handleApi(ApiException e) {
        return ResponseEntity.status(e.httpStatus())
                .body(ApiResult.error(e.getCode(), e.getMessage(), e.getDetails()));
    }

    /* 404：路径不存在，与「查询结果为空」是两件事；文案格式与 Node 版 notFoundMiddleware 一致 */
    @ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class})
    public ResponseEntity<ApiResult> handleNotFound(Exception e, HttpServletRequest req) {
        String url = req.getRequestURI();
        if (req.getQueryString() != null) {
            url += "?" + req.getQueryString();
        }
        return ResponseEntity.status(404)
                .body(ApiResult.error("NOT_FOUND", "接口不存在：" + req.getMethod() + " " + url, null));
    }

    /* 数据库唯一键冲突兜底：路由忘了检查也不把 500 抛给前端 */
    @ExceptionHandler(DuplicateKeyException.class)
    public ResponseEntity<ApiResult> handleDuplicate(DuplicateKeyException e) {
        return ResponseEntity.status(409)
                .body(ApiResult.error("DUPLICATE", "该记录已存在，请检查是否重复提交", null));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiResult> handleUnknown(Exception e) {
        log.error("[未处理异常]", e);
        return ResponseEntity.status(500)
                .body(ApiResult.error("STORAGE", "服务器内部错误，请稍后重试", null));
    }
}
