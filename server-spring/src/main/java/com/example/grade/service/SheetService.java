package com.example.grade.service;

import com.example.grade.common.ApiResult;

import java.util.Map;

public interface SheetService {
    ApiResult view(String courseId, String uid, Map<String, String> params);
    ApiResult save(String courseId, String uid, Map<String, String> params, Map<String, Object> body);
    ApiResult confirm(String courseId, String uid, Map<String, String> params, Map<String, Object> body);
    ExportPayload export(String courseId, String uid, Map<String, String> params);

    /** 导出载荷：controller 据此写文件流（错误仍走 JSON 信封） */
    record ExportPayload(String filename, String csv) {
    }
}