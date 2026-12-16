package com.example.grade.dto;

import com.example.grade.vo.UserView;

/**
 * 登录成功响应体：{token, user}，字段顺序与 Node 版一致。
 */
public record LoginResponse(String token, UserView user) {
}
