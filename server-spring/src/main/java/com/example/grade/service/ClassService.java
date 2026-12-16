package com.example.grade.service;

import com.example.grade.common.ApiResult;

import java.util.Map;

public interface ClassService {
    ApiResult list(String keyword);
    ApiResult create(Map<String, Object> body);
    ApiResult rename(String id, Map<String, Object> body);
    ApiResult delete(String id);
}