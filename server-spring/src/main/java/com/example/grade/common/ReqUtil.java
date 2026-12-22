package com.example.grade.common;

import com.example.grade.entity.Course;
import com.example.grade.mapper.CourseMapper;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

/**
 * 视图层小工具：复刻 Node 版路由里的 fmtDateTime / Number() 语义，保证 JSON 输出逐字节同构。
 */
public final class ReqUtil {

    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private ReqUtil() {
    }

    /** Node 版 fmtDateTime：本地时间 yyyy-MM-dd HH:mm */
    public static String fmt(LocalDateTime t) {
        return t == null ? null : FMT.format(t);
    }

    /** Node 版 String(n).padStart(2,'0')：只补到长度 2，超过不截断 */
    public static String pad2(long n) {
        String s = String.valueOf(n);
        return s.length() < 2 ? "0" + s : s;
    }

    /** Node 版 String(x ?? '').trim()：null/undefined 一律按空串 */
    public static String trim(Object v) {
        return v == null ? "" : String.valueOf(v).trim();
    }

    /** DECIMAL → JSON 数字：整数去掉 .0（Node Number() 语义），小数用 double */
    public static Object num(BigDecimal v) {
        if (v == null) {
            return null;
        }
        BigDecimal s = v.stripTrailingZeros();
        // 整数走 int（Node Number 序列化为无小数点的 88 而非 88.0），带小数走 double
        return s.scale() <= 0 ? (Object) (int) s.longValueExact() : (Object) s.doubleValue();
    }

    /** encodeURIComponent 语义：URLEncoder 会把空格变 + 并编码保留字，逐一还原 */
    public static String encodeURIComponent(String s) {
        return java.net.URLEncoder.encode(s, java.nio.charset.StandardCharsets.UTF_8)
                .replace("+", "%20")
                .replace("%21", "!").replace("%2A", "*").replace("%27", "'")
                .replace("%28", "(").replace("%29", ")");
    }

    /** Node 版 Number(x)：null / NaN / 非法数字一律 null */
    public static Double toNumber(Object v) {
        if (v == null) return null;
        try {
            double d = Double.parseDouble(String.valueOf(v).trim());
            return Double.isNaN(d) ? null : d;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** Node 版 Number(x) || def 语义：0 / NaN / 缺省都落到 def */
    public static long numOr(Object v, long def) {
        Double d = toNumber(v);
        return (d == null || d == 0) ? def : (long) (double) d;
    }

    /** 课程归属校验（INV-07）：顺序固定 NOT_FOUND → FORBIDDEN；FORBIDDEN 文案由调用方给定（课程域与成绩单域历史文案不同） */
    public static Course requireOwnedCourse(CourseMapper courseMapper, String courseId, String uid, String forbiddenMessage) {
        Course row = courseMapper.selectById(courseId);
        if (row == null) {
            throw new ApiException("NOT_FOUND", "课程不存在");
        }
        if (!uid.equals(row.getTeacherUid())) {
            throw new ApiException("FORBIDDEN", forbiddenMessage);
        }
        return row;
    }
}
