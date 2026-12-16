package com.example.grade.dto;

import com.example.grade.vo.UserView;

/**
 * /auth/me 响应体：{user}。
 */
public record MeResponse(UserView user) {
}
