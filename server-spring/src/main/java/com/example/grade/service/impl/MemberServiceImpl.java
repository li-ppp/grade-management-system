package com.example.grade.service.impl;

import com.example.grade.common.ApiException;
import com.example.grade.common.ApiResult;
import com.example.grade.common.ReqUtil;
import com.example.grade.entity.ClassEntity;
import com.example.grade.entity.Course;
import com.example.grade.entity.Enrollment;
import com.example.grade.mapper.ClassMapper;
import com.example.grade.mapper.CourseMapper;
import com.example.grade.mapper.EnrollmentMapper;
import com.example.grade.mapper.ScoreRowMapper;
import com.example.grade.mapper.SheetMapper;
import com.example.grade.mapper.StudentMapper;
import com.example.grade.query.MemberRow;
import com.example.grade.query.StudentRow;
import com.example.grade.service.MemberService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class MemberServiceImpl implements MemberService {

    private final CourseMapper courseMapper;
    private final EnrollmentMapper enrollmentMapper;
    private final StudentMapper studentMapper;
    private final ClassMapper classMapper;
    private final SheetMapper sheetMapper;
    private final ScoreRowMapper scoreRowMapper;

    public MemberServiceImpl(CourseMapper courseMapper, EnrollmentMapper enrollmentMapper,
                             StudentMapper studentMapper, ClassMapper classMapper,
                             SheetMapper sheetMapper, ScoreRowMapper scoreRowMapper) {
        this.courseMapper = courseMapper;
        this.enrollmentMapper = enrollmentMapper;
        this.studentMapper = studentMapper;
        this.classMapper = classMapper;
        this.sheetMapper = sheetMapper;
        this.scoreRowMapper = scoreRowMapper;
    }

    /* Number(x) || def 语义，同 StudentServiceImpl */
    private static long numOr(Object v, long def) {
        if (v == null) return def;
        try {
            double d = Double.parseDouble(String.valueOf(v).trim());
            if (Double.isNaN(d) || d == 0) return def;
            return (long) d;
        } catch (NumberFormatException e) {
            return def;
        }
    }

    /** 课程存在且属于当前教师（INV-07）；顺序固定 NOT_FOUND → FORBIDDEN */
    private Course requireOwnedCourse(String courseId, String uid) {
        Course row = courseMapper.selectById(courseId);
        if (row == null) {
            throw new ApiException("NOT_FOUND", "课程不存在");
        }
        if (!uid.equals(row.getTeacherUid())) {
            throw new ApiException("FORBIDDEN", "无权访问该课程");
        }
        return row;
    }

    private static Map<String, Object> toMemberView(MemberRow r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("enrollmentId", r.getEnrollmentId());
        m.put("studentId", r.getStudentId());
        m.put("sno", r.getSno());
        m.put("name", r.getName());
        m.put("classId", r.getJoinedClassId());
        m.put("className", r.getClassName());
        m.put("joinedAt", ReqUtil.fmt(r.getJoinedAt()));
        // 拍板：member VM 带 score 与所在分组成绩单状态，页面照原型显示「草稿 88.5」（契约 §5）
        m.put("hasScore", r.getScore() != null);
        m.put("score", ReqUtil.num(r.getScore()));
        m.put("sheetStatus", r.getSheetStatus() == null || r.getSheetStatus().isEmpty() ? null : r.getSheetStatus());
        return m;
    }

    @Override
    public ApiResult list(String courseId, String uid, Map<String, String> params) {
        requireOwnedCourse(courseId, uid);
        String classId = params.getOrDefault("classId", "").trim();
        long page = Math.max(1, numOr(params.get("page"), 1));
        long pageSize = Math.min(100, Math.max(1, numOr(params.get("pageSize"), 20)));

        Long cnt = enrollmentMapper.countMembers(courseId, classId.isEmpty() ? null : classId);
        List<MemberRow> rows = enrollmentMapper.selectMembers(courseId, classId.isEmpty() ? null : classId,
                pageSize, (page - 1) * pageSize);

        List<Map<String, Object>> list = new ArrayList<>();
        for (MemberRow r : rows) {
            list.add(toMemberView(r));
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("list", list);
        data.put("total", cnt == null ? 0 : cnt);
        return ApiResult.ok(data, "操作成功");
    }
    @Override
    @Transactional
    public ApiResult batch(String courseId, String uid, Map<String, Object> body) {
        requireOwnedCourse(courseId, uid);

        String classId = ReqUtil.trim(body == null ? null : body.get("classId"));
        if (classId.isEmpty()) {
            throw new ApiException("EMPTY", "请选择要加入的班级", Map.of("field", "classId"));
        }
        ClassEntity cls = classMapper.selectById(classId);
        if (cls == null) {
            throw new ApiException("NOT_FOUND", "班级不存在", Map.of("field", "classId"));
        }

        // Q04 已澄清：目标分组成绩单已确认 → 整批拒绝、不写任何数据（S13-AC-05 技术阻断口径）
        if (sheetMapper.selectConfirmedId(courseId, classId) != null) {
            throw new ApiException("IN_USE", "该分组成绩已确认，暂不支持调整成员", Map.of("classId", classId));
        }

        // 成员是「操作那一刻」的快照：只插入当下未加入的学生（S13-AC-04）
        List<StudentRow> all = studentMapper.selectByClass(classId);
        Set<String> joined = new HashSet<>(enrollmentMapper.selectJoinedStudentIds(courseId));
        List<StudentRow> toAdd = new ArrayList<>();
        List<Map<String, Object>> skipped = new ArrayList<>();
        for (StudentRow s : all) {
            if (joined.contains(s.getId())) {
                Map<String, Object> sk = new LinkedHashMap<>();
                sk.put("sno", s.getSno());
                sk.put("name", s.getName());
                sk.put("reason", "ALREADY_JOINED");
                skipped.add(sk);
            } else {
                toAdd.add(s);
            }
        }

        // 整批一个事务：任一条失败全部回滚，不出现半批（INV-10 精神）
        for (StudentRow s : toAdd) {
            Enrollment e = new Enrollment();
            e.setId("en_" + courseId + "_" + s.getSno());
            e.setCourseId(courseId);
            e.setStudentId(s.getId());
            e.setJoinedClassId(classId);
            enrollmentMapper.insert(e);
        }

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("added", toAdd.size());
        data.put("skipped", skipped);
        return ApiResult.ok(data, toAdd.isEmpty() ? "没有需要加入的学生" : "已加入 " + toAdd.size() + " 名成员");
    }
    @Override
    public ApiResult add(String courseId, String uid, Map<String, Object> body) {
        requireOwnedCourse(courseId, uid);

        String studentId = ReqUtil.trim(body == null ? null : body.get("studentId"));
        if (studentId.isEmpty()) {
            throw new ApiException("EMPTY", "请提供要加入的学生", Map.of("field", "studentId"));
        }

        StudentRow stu = studentMapper.selectOneRow(studentId);
        if (stu == null) {
            throw new ApiException("NOT_FOUND", "查无此学生", Map.of("field", "studentId"));
        }

        String dup = enrollmentMapper.selectIdByCourseAndStudent(courseId, studentId);
        if (dup != null) {
            throw new ApiException("DUPLICATE", "学生 " + stu.getSno() + " " + stu.getName() + " 已在该课程中",
                    Map.of("field", "studentId"));
        }

        // Q04 已澄清：该生将落入的分组已确认 → 拒绝且不写数据（S14-AC-04 技术阻断口径）
        if (sheetMapper.selectConfirmedId(courseId, stu.getClassId()) != null) {
            throw new ApiException("IN_USE", "该分组成绩已确认，暂不支持调整成员", Map.of("classId", stu.getClassId()));
        }

        String enrollmentId = "en_" + courseId + "_" + stu.getSno();
        Enrollment e = new Enrollment();
        e.setId(enrollmentId);
        e.setCourseId(courseId);
        e.setStudentId(studentId);
        e.setJoinedClassId(stu.getClassId());
        enrollmentMapper.insert(e);

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("enrollmentId", enrollmentId);
        item.put("studentId", studentId);
        item.put("sno", stu.getSno());
        item.put("name", stu.getName());
        item.put("classId", stu.getClassId());
        item.put("className", stu.getClassName());
        item.put("joinedAt", ReqUtil.fmt(LocalDateTime.now()));
        item.put("hasScore", false);
        item.put("score", null);
        item.put("sheetStatus", null);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("item", item);
        return ApiResult.ok(data, "已加入课程");
    }

    @Override
    public ApiResult remove(String courseId, String uid, String enrollmentId) {
        requireOwnedCourse(courseId, uid);

        Enrollment eng = enrollmentMapper.selectByIdAndCourse(enrollmentId, courseId);
        if (eng == null) {
            throw new ApiException("NOT_FOUND", "成员记录不存在");
        }

        // 第一道：任一成绩单里有非空分数（0 分也算有成绩）→ 拒绝（S15-AC-03）
        Long scored = scoreRowMapper.countScoredSheets(courseId, eng.getStudentId());
        long scoredSheets = scored == null ? 0 : scored;
        if (scoredSheets > 0) {
            throw new ApiException("IN_USE", "该生已有成绩记录，请先清空该生成绩后再移除", Map.of("scoredSheets", scoredSheets));
        }

        // 第二道：所在分组成绩单已最终确认（S15-AC-04）
        if (sheetMapper.selectConfirmedId(courseId, eng.getJoinedClassId()) != null) {
            throw new ApiException("IN_USE", "该生所在分组成绩单已最终确认，不能移除成员",
                    Map.of("classId", eng.getJoinedClassId()));
        }

        enrollmentMapper.deleteById(enrollmentId);
        // 空分组不残留：分组由 joined_class_id 聚合而成，末位成员移除后自然不再出现（S15-AC-02）
        return ApiResult.ok(null, "已移出课程");
    }
}