package com.example.grade.auth;

import io.jsonwebtoken.Claims;

/**
 * 登录身份（等价 Node 版 req.user）。payload 只放必要字段，绝不放密码。
 * claim 字段名与 Node 版 JWT 保持一致，两版 token 可互通。
 */
public class UserPrincipal {

    private String uid;
    private String login;
    private String role;
    private String name;
    private String sno;
    private String classId;
    private String title;

    public static UserPrincipal fromClaims(Claims c) {
        UserPrincipal u = new UserPrincipal();
        u.uid = c.get("uid", String.class);
        u.login = c.get("login", String.class);
        u.role = c.get("role", String.class);
        u.name = c.get("name", String.class);
        u.sno = c.get("sno", String.class);
        u.classId = c.get("classId", String.class);
        u.title = c.get("title", String.class);
        return u;
    }

    public static UserPrincipal of(String uid, String login, String role, String name,
                                   String sno, String classId, String title) {
        UserPrincipal u = new UserPrincipal();
        u.uid = uid;
        u.login = login;
        u.role = role;
        u.name = name;
        u.sno = sno;
        u.classId = classId;
        u.title = title;
        return u;
    }

    public String getUid() { return uid; }
    public String getLogin() { return login; }
    public String getRole() { return role; }
    public String getName() { return name; }
    public String getSno() { return sno; }
    public String getClassId() { return classId; }
    public String getTitle() { return title; }
}
