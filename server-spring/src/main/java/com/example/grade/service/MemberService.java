package com.example.grade.service;

import com.example.grade.common.ApiResult;

import java.util.Map;

public interface MemberService {
    ApiResult list(String courseId, String uid, Map<String, String> params);
    ApiResult batch(String courseId, String uid, Map<String, Object> body);
    ApiResult add(String courseId, String uid, Map<String, Object> body);
    ApiResult remove(String courseId, String uid, String enrollmentId);
}