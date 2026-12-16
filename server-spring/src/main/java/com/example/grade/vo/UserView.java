package com.example.grade.vo;

import com.fasterxml.jackson.annotation.JsonPropertyOrder;

/**
 * 账号视图模型：等价 Node 版 toUserView(row)。字段名与顺序保持一致；
 * 绝不包含 password_hash。sno/classId/title 学生与教师互斥，允许为 null（Node 版同样输出 null）。
 */
@JsonPropertyOrder({ "uid", "login", "role", "name", "sno", "classId", "title" })
public class UserView {

    private String uid;
    private String login;
    private String role;
    private String name;
    private String sno;
    private String classId;
    private String title;

    public String getUid() { return uid; }
    public void setUid(String uid) { this.uid = uid; }

    public String getLogin() { return login; }
    public void setLogin(String login) { this.login = login; }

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
}
