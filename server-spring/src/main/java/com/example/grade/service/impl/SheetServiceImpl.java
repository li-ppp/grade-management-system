package com.example.grade.service.impl;

import com.example.grade.common.ApiException;
import com.example.grade.common.ApiResult;
import com.example.grade.common.ReqUtil;
import com.example.grade.entity.ClassEntity;
import com.example.grade.entity.Course;
import com.example.grade.mapper.ClassMapper;
import com.example.grade.mapper.CourseMapper;
import com.example.grade.mapper.SheetMapper;
import com.example.grade.mapper.ScoreRowMapper;
import com.example.grade.query.SheetRow;
import com.example.grade.query.SheetStudentRow;
import com.example.grade.service.SheetService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class SheetServiceImpl implements SheetService {

    private final SheetMapper sheetMapper;
    private final ScoreRowMapper scoreRowMapper;
    private final CourseMapper courseMapper;
    private final ClassMapper classMapper;

    public SheetServiceImpl(SheetMapper sheetMapper, ScoreRowMapper scoreRowMapper,
                            CourseMapper courseMapper, ClassMapper classMapper) {
        this.sheetMapper = sheetMapper;
        this.scoreRowMapper = scoreRowMapper;
        this.courseMapper = courseMapper;
        this.classMapper = classMapper;
    }

    /* Number(x) || 缺省 与 NaN 判定，同前两个 impl */
    private static Double toNumber(Object v) {
        if (v == null) return null;
        try {
            double d = Double.parseDouble(String.valueOf(v).trim());
            return Double.isNaN(d) ? null : d;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** classId 必填 + 班级存在（归属课程与班级两级都查） */
    private static String requireClassId(Map<String, String> params) {
        String classId = params == null ? "" : params.getOrDefault("classId", "").trim();
        if (classId.isEmpty()) {
            throw new ApiException("EMPTY", "请选择班级", Map.of("field", "classId"));
        }
        return classId;
    }

    private void requireClassExists(String classId) {
        if (classMapper.selectById(classId) == null) {
            throw new ApiException("NOT_FOUND", "班级不存在", Map.of("field", "classId"));
        }
    }

    private void requireOwnedCourse(String courseId, String uid) {
        Course row = courseMapper.selectById(courseId);
        if (row == null) {
            throw new ApiException("NOT_FOUND", "课程不存在");
        }
        if (!uid.equals(row.getTeacherUid())) {
            throw new ApiException("FORBIDDEN", "无权访问该课程的成绩");
        }
    }

    /** 分数校验：null 表示合法（清空存 NULL，不是 0 —— INV-01） */
    private static String scoreFailureReason(Object raw) {
        if (raw == null) return null;
        String s = String.valueOf(raw);
        if (s.isEmpty()) return null;
        String t = s.trim();
        Double n;
        if (t.isEmpty()) {
            n = 0.0;                       // Number(' ') = 0，与 Node 一致
        } else {
            try {
                n = Double.parseDouble(t);
            } catch (NumberFormatException e) {
                return "分数必须是数字";
            }
        }
        if (n.isNaN() || n.isInfinite()) return "分数必须是数字";
        if (n < 0 || n > 100) return "分数 " + raw + " 超出 0—100 的范围";
        if (Math.round(n * 10) != n * 10) return "分数 " + raw + " 超过一位小数";
        return null;
    }

    private static Map<String, Object> failRow(String studentId, String sno, String name, String reason) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("studentId", studentId);
        m.put("sno", sno);
        m.put("name", name);
        m.put("reason", reason);
        return m;
    }

    /** 读整份 sheet（rows 带学号姓名，按学号排序） */
    private Map<String, Object> readSheet(String courseId, String classId) {
        SheetRow sh = sheetMapper.selectByCourseClass(courseId, classId);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (SheetStudentRow r : sheetMapper.selectSheetRows(sh.getId())) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("studentId", r.getStudentId());
            m.put("sno", r.getSno());
            m.put("name", r.getName());
            m.put("score", ReqUtil.num(r.getScore()));
            rows.add(m);
        }
        Map<String, Object> sheet = new LinkedHashMap<>();
        sheet.put("id", sh.getId());
        sheet.put("courseId", courseId);
        sheet.put("classId", classId);
        sheet.put("status", sh.getStatus());
        sheet.put("version", sh.getVersion() == null ? 0 : sh.getVersion());
        sheet.put("confirmedAt", ReqUtil.fmt(sh.getConfirmedAt()));
        sheet.put("rows", rows);
        return sheet;
    }
    @Override
    @Transactional
    public ApiResult view(String courseId, String uid, Map<String, String> params) {
        String classId = requireClassId(params);
        requireClassExists(classId);
        requireOwnedCourse(courseId, uid);

        // 1. 没有成绩单就建（version 1，draft）
        String sheetId = "sh_" + courseId + "_" + classId;
        SheetRow sh = sheetMapper.selectForUpdate(courseId, classId);
        if (sh == null) {
            sheetMapper.insertDraft(sheetId, courseId, classId);
        }

        // 2. 按当前成员同步行集合：漏行的补 NULL，移出的删行（漏做会让后加入者躲过确认校验）
        Set<String> memberIds = new HashSet<>(sheetMapper.selectMemberIds(courseId, classId));
        Set<String> existingIds = new HashSet<>(sheetMapper.selectRowStudentIds(sheetId));
        for (String sid : memberIds) {
            if (!existingIds.contains(sid)) {
                sheetMapper.insertRowNull(sheetId, sid);
            }
        }
        for (String sid : existingIds) {
            if (!memberIds.contains(sid)) {
                sheetMapper.deleteRow(sheetId, sid);
            }
        }

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("sheet", readSheet(courseId, classId));
        return ApiResult.ok(data, "操作成功");
    }

    @Override
    @Transactional
    public ApiResult save(String courseId, String uid, Map<String, String> params, Map<String, Object> body) {
        String classId = requireClassId(params);
        requireClassExists(classId);
        requireOwnedCourse(courseId, uid);

        Double version = toNumber(body == null ? null : body.get("version"));
        if (version == null) {
            throw new ApiException("EMPTY", "缺少版本号，请刷新后重试");
        }
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rows = body.get("rows") instanceof List ? (List<Map<String, Object>>) body.get("rows") : List.of();

        // 1. 行锁：并发保存在这里排队（INV-05）
        SheetRow sh = sheetMapper.selectForUpdate(courseId, classId);
        if (sh == null) {
            throw new ApiException("NOT_FOUND", "成绩单不存在，请刷新后重试");
        }
        // 2. 已确认 → 一律拒绝（INV-03）
        if ("confirmed".equals(sh.getStatus())) {
            throw new ApiException("FORBIDDEN", "该班成绩已最终确认并公布，不能再修改");
        }
        // 3. 版本不符 → CONFLICT，绝不覆盖（S20）
        if (sh.getVersion() == null || sh.getVersion().doubleValue() != version) {
            throw new ApiException("CONFLICT", "成绩已被他人或另一窗口更新，请先查看最新结果",
                    Map.of("latestVersion", sh.getVersion() == null ? 0 : sh.getVersion()));
        }

        // 4. 整批校验：任何一行非法就全部不写（INV-10）
        Set<String> known = new HashSet<>(sheetMapper.selectRowStudentIds(sh.getId()));
        List<String> ids = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Object sid = row == null ? null : row.get("studentId");
            ids.add(sid == null ? "" : String.valueOf(sid));
        }
        Map<String, SheetStudentRow> stuMap = new LinkedHashMap<>();
        if (!ids.isEmpty()) {
            for (SheetStudentRow s : sheetMapper.selectStudentsByIds(ids)) {
                stuMap.put(s.getStudentId(), s);
            }
        }

        List<Map<String, Object>> fails = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            String studentId = row == null ? "" : row.get("studentId") == null ? "" : String.valueOf(row.get("studentId"));
            SheetStudentRow stu = stuMap.get(studentId);
            if (!known.contains(studentId) || stu == null) {
                fails.add(failRow(studentId, stu == null ? "—" : stu.getSno(), stu == null ? "—" : stu.getName(), "学生不在该班级分组"));
                continue;
            }
            String reason = scoreFailureReason(row == null ? null : row.get("score"));
            if (reason != null) {
                fails.add(failRow(studentId, stu.getSno(), stu.getName(), reason));
            }
        }
        if (!fails.isEmpty()) {
            throw new ApiException("INVALID", "有 " + fails.size() + " 名学生填写的分数不合法，本次不保存任何改动",
                    Map.of("failures", fails));
        }

        // 5. 写行 + 6. 版本 +1
        for (Map<String, Object> row : rows) {
            Object raw = row.get("score");
            Double score;
            if (raw == null || (raw instanceof String s && s.isEmpty())) {
                score = null;
            } else {
                score = toNumber(raw);
            }
            scoreRowMapper.upsertScore(sh.getId(), String.valueOf(row.get("studentId")), score);
        }
        sheetMapper.incrementVersion(sh.getId());

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("sheet", readSheet(courseId, classId));
        return ApiResult.ok(data, "已暂存");
    }
    @Override
    @Transactional
    public ApiResult confirm(String courseId, String uid, Map<String, String> params, Map<String, Object> body) {
        String classId = requireClassId(params);
        requireClassExists(classId);
        requireOwnedCourse(courseId, uid);

        Double version = toNumber(body == null ? null : body.get("version"));
        if (version == null) {
            throw new ApiException("EMPTY", "缺少版本号，请刷新后重试");
        }

        SheetRow sh = sheetMapper.selectForUpdate(courseId, classId);
        if (sh == null) {
            throw new ApiException("NOT_FOUND", "成绩单不存在，请刷新后重试");
        }
        if ("confirmed".equals(sh.getStatus())) {
            throw new ApiException("FORBIDDEN", "该班成绩已最终确认并公布，不能重复确认");
        }
        if (sh.getVersion() == null || sh.getVersion().doubleValue() != version) {
            throw new ApiException("CONFLICT", "成绩已被他人或另一窗口更新，请先查看最新结果",
                    Map.of("latestVersion", sh.getVersion() == null ? 0 : sh.getVersion()));
        }

        // 齐备校验按「当前成员」而不是表里已有的行：行缺失视为未录入（S19-AC-03 防漏行）
        Map<String, Object> scoreMap = new LinkedHashMap<>();
        for (SheetStudentRow r : sheetMapper.selectSheetRows(sh.getId())) {
            scoreMap.put(r.getStudentId(), r.getScore());
        }

        List<Map<String, Object>> fails = new ArrayList<>();
        for (SheetStudentRow m : sheetMapper.selectMemberStudents(courseId, classId)) {
            if (!scoreMap.containsKey(m.getStudentId()) || scoreMap.get(m.getStudentId()) == null) {
                fails.add(failRow(m.getStudentId(), m.getSno(), m.getName(), "成绩未录入"));
            }
        }
        if (!fails.isEmpty()) {
            throw new ApiException("INVALID", "本次确认未通过：该班仍有 " + fails.size() + " 名学生未录入成绩，整班维持未公布状态",
                    Map.of("failures", fails));
        }

        sheetMapper.confirmSheet(sh.getId());

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("sheet", readSheet(courseId, classId));
        return ApiResult.ok(data, "最终确认成功");
    }

    /* ---------- S25 导出成绩 CSV（仅已确认） ---------- */
    /** CSV 字段转义：含逗号/引号/换行的字段加引号，内部引号双写 */
    private static String csvField(Object value) {
        String s = value == null ? "" : String.valueOf(value);
        if (s.matches(".*[\",\\r\\n].*")) {
            return "\"" + s.replace("\"", "\"\"") + "\"";
        }
        return s;
    }


    @Override
    public ExportPayload export(String courseId, String uid, Map<String, String> params) {
        String classId = requireClassId(params);
        requireClassExists(classId);
        requireOwnedCourse(courseId, uid);

        Course course = courseMapper.selectById(courseId);
        ClassEntity cls = classMapper.selectById(classId);

        // 拍板（2026-12-02）：导出=公布后的存档动作，仅 confirmed 可导
        SheetRow sh = sheetMapper.selectByCourseClass(courseId, classId);
        if (sh == null || !"confirmed".equals(sh.getStatus())) {
            throw new ApiException("FORBIDDEN", "该班成绩尚未最终确认，请先确认后导出");
        }

        List<SheetStudentRow> rows = sheetMapper.selectSheetRows(sh.getId());
        StringBuilder csv = new StringBuilder("\uFEFF");
        csv.append("学号,姓名,分数");
        for (SheetStudentRow r : rows) {
            csv.append("\r\n");
            Object score = r.getScore() == null ? "" : ReqUtil.num(r.getScore());
            csv.append(csvField(r.getSno())).append(',')
                    .append(csvField(r.getName())).append(',')
                    .append(csvField(score));
        }
        csv.append("\r\n");

        // Windows 文件名非法字符兜底替换
        String filename = course.getCode().replaceAll("[\\\\/:*?\"<>|]", "_") + "-"
                + cls.getName().replaceAll("[\\\\/:*?\"<>|]", "_") + ".csv";
        return new ExportPayload(filename, csv.toString());
    }
}
