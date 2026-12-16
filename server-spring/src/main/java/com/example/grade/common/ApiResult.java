package com.example.grade.common;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;

/**
 * 统一响应信封：{ok, code, message, data}，code 用契约 §4.1 的字符串码。
 * 字段声明顺序即 JSON 输出顺序：成功序列 = Node 版 sendOk；details 仅在错误时出现，
 * 成功响应不携带 details 键，与 Node 版逐键一致。
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
@JsonPropertyOrder({ "ok", "code", "message", "data", "details" })
public class ApiResult {

    private boolean ok;
    private String code;
    private String message;
    private Object data;
    private Object details;

    public static ApiResult ok(Object data, String message) {
        ApiResult r = new ApiResult();
        r.ok = true;
        r.code = "OK";
        r.message = message;
        r.data = data;
        return r;
    }

    public static ApiResult error(String code, String message, Object details) {
        ApiResult r = new ApiResult();
        r.ok = false;
        r.code = code;
        r.message = message;
        r.details = details;
        return r;
    }

    public boolean isOk() { return ok; }
    public void setOk(boolean ok) { this.ok = ok; }

    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }

    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }

    public Object getData() { return data; }
    public void setData(Object data) { this.data = data; }

    public Object getDetails() { return details; }
    public void setDetails(Object details) { this.details = details; }
}
