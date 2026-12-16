package com.example.grade.dto;

/**
 * 登录 / 改密请求体。空体（required=false）时 Spring 给 null，
 * 由 service 层的 trim + 空判逻辑统一转 EMPTY，与 Node 版 req.body?.x ?? '' 行为一致。
 */
public class LoginRequest {

    private String username;
    private String password;
    // PUT /password 复用同一请求体形状：oldPassword / newPassword
    private String oldPassword;
    private String newPassword;

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }

    public String getOldPassword() { return oldPassword; }
    public void setOldPassword(String oldPassword) { this.oldPassword = oldPassword; }

    public String getNewPassword() { return newPassword; }
    public void setNewPassword(String newPassword) { this.newPassword = newPassword; }
}
