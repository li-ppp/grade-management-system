package com.example.grade.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

import java.time.LocalDateTime;

/**
 * users 表实体（账号：教师 + 学生）。camelCase 字段由 MP 自动映射 snake_case 列。
 * password_hash 只在本层与 service 间流转，响应一律走 UserView，绝不外泄。
 */
@TableName("users")
public class User {

    @TableId(value = "id", type = IdType.INPUT)
    private String id;
    private String login;
    private String passwordHash;
    private String role;
    private String name;
    private String sno;
    private String classId;
    private String title;
    private LocalDateTime createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getLogin() { return login; }
    public void setLogin(String login) { this.login = login; }

    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }

    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getSno() { return sno; }
    public void setSno(String sno) { this.sno = sno; }

    public String getClassId() { return classId; }
    public void setClassId(String classId) { this.classId = classId; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
