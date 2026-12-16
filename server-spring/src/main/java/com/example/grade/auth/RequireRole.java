package com.example.grade.auth;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * 限定角色（等价 Node 版 requireRole）。打在 controller 方法上，
 * 拦截器按注解判角色：越权一律 403，不泄露对方数据是否存在（INV-07 / INV-08 入口防线）。
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface RequireRole {
    String value();
}
