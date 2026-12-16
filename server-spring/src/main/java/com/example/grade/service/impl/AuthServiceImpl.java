package com.example.grade.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.example.grade.auth.JwtService;
import com.example.grade.auth.UserPrincipal;
import com.example.grade.common.ApiException;
import com.example.grade.dto.LoginRequest;
import com.example.grade.dto.LoginResponse;
import com.example.grade.entity.User;
import com.example.grade.mapper.UserMapper;
import com.example.grade.service.AuthService;
import com.example.grade.vo.UserView;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.regex.Pattern;

@Service
public class AuthServiceImpl implements AuthService {

    /* 与 Node 版同一条正则：新口令 6—20 位字母或数字（S24） */
    private static final Pattern NEW_PWD_RE = Pattern.compile("^[A-Za-z0-9]{6,20}$");

    private final UserMapper userMapper;
    private final BCryptPasswordEncoder encoder;
    private final JwtService jwtService;

    public AuthServiceImpl(UserMapper userMapper, BCryptPasswordEncoder encoder, JwtService jwtService) {
        this.userMapper = userMapper;
        this.encoder = encoder;
        this.jwtService = jwtService;
    }

    private static String trimmed(String s) {
        return s == null ? "" : s.trim();
    }

    private static UserView toView(User row) {
        UserView v = new UserView();
        v.setUid(row.getId());
        v.setLogin(row.getLogin());
        v.setRole(row.getRole());
        v.setName(row.getName());
        v.setSno(row.getSno());
        v.setClassId(row.getClassId());
        v.setTitle(row.getTitle());
        return v;
    }

    @Override
    public LoginResponse login(LoginRequest request) {
        String username = trimmed(request == null ? null : request.getUsername());
        String password = trimmed(request == null ? null : request.getPassword());

        // 空值单独给 EMPTY，让前端能做「字段级红字」
        if (username.isEmpty() || password.isEmpty()) {
            throw new ApiException("EMPTY", "请输入账号和口令");
        }

        User row = userMapper.selectOne(
                new LambdaQueryWrapper<User>().eq(User::getLogin, username).last("LIMIT 1"));

        // 账号不存在与口令错误返回同一句，避免账号枚举
        if (row == null || !encoder.matches(password, row.getPasswordHash())) {
            throw new ApiException("BAD_CREDENTIALS", "登录名或口令不正确，请重新输入");
        }

        UserView user = toView(row);
        String token = jwtService.sign(UserPrincipal.of(
                user.getUid(), user.getLogin(), user.getRole(), user.getName(),
                user.getSno(), user.getClassId(), user.getTitle()));
        return new LoginResponse(token, user);
    }

    @Override
    public UserView me(String uid) {
        User row = userMapper.selectById(uid);
        if (row == null) {
            // 账号被删除后，旧 token 不应继续可用（INV-06）
            throw new ApiException("UNAUTHORIZED", "账号已失效，请重新登录");
        }
        return toView(row);
    }

    @Override
    public void changePassword(String uid, LoginRequest request) {
        String oldPwd = trimmed(request == null ? null : request.getOldPassword());
        String newPwd = trimmed(request == null ? null : request.getNewPassword());

        if (oldPwd.isEmpty() || newPwd.isEmpty()) {
            throw new ApiException("EMPTY", "请输入当前口令与新口令");
        }
        if (!NEW_PWD_RE.matcher(newPwd).matches()) {
            throw new ApiException("INVALID", "新口令须为 6—20 位字母或数字",
                    java.util.Map.of("field", "newPassword"));
        }
        if (newPwd.equals(oldPwd)) {
            throw new ApiException("INVALID", "新口令不能与当前口令相同",
                    java.util.Map.of("field", "newPassword"));
        }

        User row = userMapper.selectById(uid);
        if (row == null) {
            throw new ApiException("UNAUTHORIZED", "账号已失效，请重新登录");
        }
        if (!encoder.matches(oldPwd, row.getPasswordHash())) {
            throw new ApiException("BAD_CREDENTIALS", "当前口令不正确");
        }

        // updateById 只更新非 null 字段，等价 Node 版的定点 UPDATE
        User update = new User();
        update.setId(uid);
        update.setPasswordHash(encoder.encode(newPwd));
        userMapper.updateById(update);
    }
}
