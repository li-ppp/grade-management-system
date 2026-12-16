package com.example.grade.service;

import com.example.grade.dto.LoginRequest;
import com.example.grade.dto.LoginResponse;
import com.example.grade.vo.UserView;

public interface AuthService {

    LoginResponse login(LoginRequest request);

    UserView me(String uid);

    void changePassword(String uid, LoginRequest request);
}
