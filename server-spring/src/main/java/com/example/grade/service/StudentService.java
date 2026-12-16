package com.example.grade.service;

import com.example.grade.common.ApiResult;

import java.util.Map;

public interface StudentService {
    ApiResult list(Map<String, String> params);
    ApiResult create(Map<String, Object> body);
    ApiResult patch(String id, Map<String, Object> body);
    ApiResult delete(String id);
}