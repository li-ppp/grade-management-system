package com.example.grade.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.example.grade.common.ApiException;
import com.example.grade.common.ApiResult;
import com.example.grade.common.ReqUtil;
import com.example.grade.entity.Course;
import com.example.grade.mapper.CourseMapper;
import com.example.grade.mapper.EnrollmentMapper;
import com.example.grade.mapper.ScoreRowMapper;
import com.example.grade.mapper.SheetMapper;
import com.example.grade.query.ClassStatRow;
import com.example.grade.query.CourseAggRow;
import com.example.grade.query.CourseGroupRow;
import com.example.grade.query.FailedStudentRow;
import com.example.grade.service.CourseService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class CourseServiceImpl implements CourseService {

    /* 拍板口径：代码 2–20 位，大写字母/数字/连字符；小写由这里统一转大写后校验 */
    private static final Pattern CODE_RE = Pattern.compile("^[A-Z0-9-]{2,20}$");

    private final CourseMapper courseMapper;
    private final EnrollmentMapper enrollmentMapper;
    private final SheetMapper sheetMapper;
    private final ScoreRowMapper scoreRowMapper;

    public CourseServiceImpl(CourseMapper courseMapper, EnrollmentMapper enrollmentMapper,
                             SheetMapper sheetMapper, ScoreRowMapper scoreRowMapper) {
        this.courseMapper = courseMapper;
        this.enrollmentMapper = enrollmentMapper;
        this.sheetMapper = sheetMapper;
        this.scoreRowMapper = scoreRowMapper;
    }

    private static long lv(Long v) {
        return v == null ? 0 : v;
    }

    /** 聚合行 → 契约 §4 的课程视图模型；unrecorded 用差值补齐 */
    private static Map<String, Object> toCourseView(CourseAggRow r) {
        long memberCount = lv(r.getMemberCount());
        long scoredCount = lv(r.getScoredCount());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("code", r.getCode());
        m.put("name", r.getName());
        m.put("teacherUid", r.getTeacherUid());
        m.put("createdAt", ReqUtil.fmt(r.getCreatedAt()));
        m.put("memberCount", memberCount);
        m.put("classCount", lv(r.getClassCount()));
        m.put("scoredCount", scoredCount);
        m.put("unrecordedCount", memberCount - scoredCount);
        m.put("failedCount", lv(r.getFailedCount()));
        m.put("confirmedCount", lv(r.getConfirmedCount()));
        return m;
    }

    @Override
    public ApiResult list(String uid) {
        List<Map<String, Object>> list = new ArrayList<>();
        for (CourseAggRow r : courseMapper.selectAggList(uid)) {
            list.add(toCourseView(r));
        }
        // 没有课程返回空列表而不是 404：空态是正常业务状态
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("list", list);
        data.put("total", list.size());
        return ApiResult.ok(data, "操作成功");
    }
    @Override
    public ApiResult create(String uid, Map<String, Object> body) {
        // 归属一律取当前登录教师；请求体里塞 teacherUid 也不看（S11-AC-03）
        String code = ReqUtil.trim(body == null ? null : body.get("code")).toUpperCase(Locale.ROOT);
        String name = ReqUtil.trim(body == null ? null : body.get("name"));

        if (name.isEmpty()) {
            throw new ApiException("EMPTY", "请输入课程名称", Map.of("field", "name"));
        }
        if (!CODE_RE.matcher(code).matches()) {
            throw new ApiException("INVALID", "课程代码须为 2–20 位大写字母、数字或连字符", Map.of("field", "code"));
        }

        Course dup = courseMapper.selectOne(
                new LambdaQueryWrapper<Course>().eq(Course::getCode, code).last("LIMIT 1"));
        if (dup != null) {
            throw new ApiException("DUPLICATE", "课程代码 " + code + " 已被使用", Map.of("field", "code"));
        }

        // id = crs_ + 两位序号；超过 99 门自然升到三位（padStart 只补到长度 2）
        Long n = courseMapper.selectMaxNo();
        String id = "crs_" + ReqUtil.pad2((n == null ? 0 : n) + 1);

        Course c = new Course();
        c.setId(id);
        c.setCode(code);
        c.setName(name);
        c.setTeacherUid(uid);
        courseMapper.insert(c);

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", id);
        item.put("code", code);
        item.put("name", name);
        item.put("teacherUid", uid);
        item.put("createdAt", ReqUtil.fmt(LocalDateTime.now()));
        item.put("memberCount", 0);
        item.put("classCount", 0);
        item.put("scoredCount", 0);
        item.put("unrecordedCount", 0);
        item.put("failedCount", 0);
        item.put("confirmedCount", 0);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("item", item);
        return ApiResult.ok(data, "课程已创建");
    }

    @Override
    public ApiResult detail(String uid, String courseId) {
        CourseAggRow row = courseMapper.selectDetail(courseId);
        // 顺序固定：先 NOT_FOUND 再 FORBIDDEN，否则会泄露「别人的课程存在」（INV-07）
        if (row == null) {
            throw new ApiException("NOT_FOUND", "课程不存在");
        }
        if (!uid.equals(row.getTeacherUid())) {
            throw new ApiException("FORBIDDEN", "无权访问该课程");
        }

        // 分组按 joined_class_id 聚合（INV-02）；没有成绩单的分组 sheetStatus 为 null（未开始）
        List<Map<String, Object>> groups = new ArrayList<>();
        for (CourseGroupRow g : courseMapper.selectGroups(courseId)) {
            Map<String, Object> gm = new LinkedHashMap<>();
            gm.put("classId", g.getClassId());
            gm.put("className", g.getClassName());
            gm.put("memberCount", lv(g.getMemberCount()));
            gm.put("sheetStatus", g.getSheetStatus() == null || g.getSheetStatus().isEmpty() ? null : g.getSheetStatus());
            groups.add(gm);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("item", toCourseView(row));
        data.put("groups", groups);
        return ApiResult.ok(data, "操作成功");
    }
    @Override
    @Transactional
    public ApiResult delete(String uid, String courseId) {
        Course row = courseMapper.selectById(courseId);
        if (row == null) {
            throw new ApiException("NOT_FOUND", "课程不存在");
        }
        if (!uid.equals(row.getTeacherUid())) {
            throw new ApiException("FORBIDDEN", "无权删除该课程");
        }

        long memberCount = lv(enrollmentMapper.countMembers(courseId, null));
        if (memberCount > 0) {
            throw new ApiException("IN_USE",
                    "课程仍有 " + memberCount + " 名成员，直接删除会让这些成员的成绩失去归属。请先逐一移出成员，或保留该课程；有成员的课程不允许删除。",
                    Map.of("memberCount", memberCount));
        }

        // 0 成员才到这里；空成绩单理论上一并清掉防脏数据（score_rows 先于 scoresheets）
        scoreRowMapper.deleteByCourseSheets(courseId);
        sheetMapper.deleteByCourse(courseId);
        courseMapper.deleteById(courseId);
        return ApiResult.ok(null, "课程已删除");
    }

    @Override
    public ApiResult stats(String uid, String courseId) {
        Course course = courseMapper.selectById(courseId);
        if (course == null) {
            throw new ApiException("NOT_FOUND", "课程不存在");
        }
        if (!uid.equals(course.getTeacherUid())) {
            throw new ApiException("FORBIDDEN", "无权访问该课程的统计");
        }

        // 按班聚合：分数行按「课程 + 加入时班级」的成绩单挂到成员身上
        List<Map<String, Object>> byClass = new ArrayList<>();
        long memberTotal = 0;
        long unrecordedTotal = 0;
        long failedTotal = 0;
        long band80 = 0;
        long band60 = 0;
        for (ClassStatRow r : courseMapper.selectClassStats(courseId)) {
            long memberCount = lv(r.getMemberCount());
            long unrecorded = lv(r.getUnrecorded());
            long failed = lv(r.getFailed());
            memberTotal += memberCount;
            unrecordedTotal += unrecorded;
            failedTotal += failed;
            band80 += lv(r.getBand80100());
            band60 += lv(r.getBand6079());

            Map<String, Object> bands = new LinkedHashMap<>();
            bands.put("80-100", lv(r.getBand80100()));
            bands.put("60-79", lv(r.getBand6079()));
            bands.put("0-59", failed);

            Map<String, Object> m = new LinkedHashMap<>();
            m.put("classId", r.getClassId());
            m.put("className", r.getClassName());
            m.put("memberCount", memberCount);
            m.put("unrecordedCount", unrecorded);
            m.put("failedCount", failed);
            m.put("passedCount", memberCount - unrecorded - failed);
            m.put("status", r.getSheetStatus() == null || r.getSheetStatus().isEmpty() ? null : r.getSheetStatus());
            m.put("bands", bands);
            byClass.add(m);
        }

        List<Map<String, Object>> failedStudents = new ArrayList<>();
        for (FailedStudentRow r : courseMapper.selectFailedStudents(courseId)) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("sno", r.getSno());
            m.put("name", r.getName());
            m.put("className", r.getClassName());
            m.put("score", ReqUtil.num(r.getScore()));
            failedStudents.add(m);
        }

        // 口径：分母是课程全部成员；NULL 才是未录入，0 是有效分且计入不及格
        Map<String, Object> bands = new LinkedHashMap<>();
        bands.put("80-100", band80);
        bands.put("60-79", band60);
        bands.put("0-59", failedTotal);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("courseId", course.getId());
        data.put("courseName", course.getName());
        data.put("memberCount", memberTotal);
        data.put("unrecordedCount", unrecordedTotal);
        data.put("failedCount", failedTotal);
        data.put("passedCount", memberTotal - unrecordedTotal - failedTotal);
        data.put("bands", bands);
        data.put("byClass", byClass);
        data.put("failedStudents", failedStudents);
        return ApiResult.ok(data, "操作成功");
    }
}