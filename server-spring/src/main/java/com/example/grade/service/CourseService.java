package com.example.grade.service;

import com.example.grade.common.ApiResult;

import java.util.Map;

public interface CourseService {
    ApiResult list(String uid);
    ApiResult create(String uid, Map<String, Object> body);
    ApiResult detail(String uid, String courseId);
    ApiResult delete(String uid, String courseId);
    ApiResult stats(String uid, String courseId);
}