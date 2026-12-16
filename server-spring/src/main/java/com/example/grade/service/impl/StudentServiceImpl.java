package com.example.grade.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.example.grade.common.ApiException;
import com.example.grade.common.ApiResult;
import com.example.grade.entity.Student;
import com.example.grade.entity.User;
import com.example.grade.mapper.ClassMapper;
import com.example.grade.mapper.EnrollmentMapper;
import com.example.grade.mapper.ScoreRowMapper;
import com.example.grade.mapper.StudentMapper;
import com.example.grade.mapper.UserMapper;
import com.example.grade.query.StudentRow;
import com.example.grade.service.StudentService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class StudentServiceImpl implements StudentService {

    private static final Pattern SNO_RE = Pattern.compile("^\\d{8,12}$");
    private static final String INITIAL_PWD = "123456";

    private final StudentMapper studentMapper;
    private final UserMapper userMapper;
    private final ClassMapper classMapper;
    private final EnrollmentMapper enrollmentMapper;
    private final ScoreRowMapper scoreRowMapper;
    private final BCryptPasswordEncoder encoder;

    public StudentServiceImpl(StudentMapper studentMapper, UserMapper userMapper, ClassMapper classMapper,
                              EnrollmentMapper enrollmentMapper, ScoreRowMapper scoreRowMapper,
                              BCryptPasswordEncoder encoder) {
        this.studentMapper = studentMapper;
        this.userMapper = userMapper;
        this.classMapper = classMapper;
        this.enrollmentMapper = enrollmentMapper;
        this.scoreRowMapper = scoreRowMapper;
        this.encoder = encoder;
    }

    /* Number(x) || def 语义：0 / NaN / 缺省都落到 def */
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

    /* Node PATCH 语义：字段存在时 String(v).trim()，null 会变成字面量 "null"（与 Node 一致） */
    private static String jsTrim(Object v) {
        return String.valueOf(v).trim();
    }

    private static Map<String, Object> toStudentView(StudentRow r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("sno", r.getSno());
        m.put("name", r.getName());
        m.put("classId", r.getClassId());
        m.put("className", r.getClassName());
        m.put("login", r.getLogin() != null ? r.getLogin() : r.getSno());
        m.put("uid", r.getUid());
        return m;
    }

    @Override
    public ApiResult list(Map<String, String> params) {
        String classId = params.getOrDefault("classId", "").trim();
        String keyword = params.getOrDefault("keyword", "").trim();
        long page = Math.max(1, numOr(params.get("page"), 1));
        long pageSize = Math.min(100, Math.max(1, numOr(params.get("pageSize"), 20)));
        String courseId = params.getOrDefault("courseId", "").trim();
        String kw = keyword.isEmpty() ? null : "%" + keyword + "%";

        long total = studentMapper.countList(
                classId.isEmpty() ? null : classId, keyword.isEmpty() ? null : keyword, kw);
        List<StudentRow> rows = studentMapper.selectRows(
                classId.isEmpty() ? null : classId, keyword.isEmpty() ? null : keyword, kw,
                courseId.isEmpty() ? null : courseId, pageSize, (page - 1) * pageSize);

        List<Map<String, Object>> list = new ArrayList<>();
        for (StudentRow r : rows) {
            Map<String, Object> m = toStudentView(r);
            // 仅 courseId 查询时携带（契约 §3 可选字段）
            if (!courseId.isEmpty()) {
                m.put("enrolled", r.getEnrolled() != null && r.getEnrolled() == 1);
            }
            list.add(m);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("list", list);
        data.put("total", total);
        return ApiResult.ok(data, "操作成功");
    }
    @Override
    @Transactional
    public ApiResult create(Map<String, Object> body) {
        String sno = body == null ? "" : body.get("sno") == null ? "" : String.valueOf(body.get("sno")).trim();
        String name = body == null ? "" : body.get("name") == null ? "" : String.valueOf(body.get("name")).trim();
        String classId = body == null ? "" : body.get("classId") == null ? "" : String.valueOf(body.get("classId")).trim();

        if (sno.isEmpty() || name.isEmpty() || classId.isEmpty()) {
            String field = sno.isEmpty() ? "sno" : name.isEmpty() ? "name" : "classId";
            throw new ApiException("EMPTY", "学号、姓名与所属班级都要填写", Map.of("field", field));
        }
        if (!SNO_RE.matcher(sno).matches()) {
            throw new ApiException("INVALID", "学号须为 8–12 位数字", Map.of("field", "sno"));
        }
        if (name.length() > 20) {
            throw new ApiException("INVALID", "姓名最多 20 字", Map.of("field", "name"));
        }

        com.example.grade.entity.ClassEntity cls = classMapper.selectById(classId);
        if (cls == null) {
            throw new ApiException("NOT_FOUND", "所属班级不存在", Map.of("field", "classId"));
        }

        // 登录名即学号：users.login 全局唯一，这里查重即学号查重
        User dup = userMapper.selectOne(new LambdaQueryWrapper<User>().eq(User::getLogin, sno).last("LIMIT 1"));
        if (dup != null) {
            throw new ApiException("DUPLICATE", "学号 " + sno + " 已被使用", Map.of("field", "sno"));
        }

        String uid = "acc_" + sno;
        String stuId = "stu_" + sno;

        // 任一条失败整体回滚：不会出现「有档案没账号」或「有账号没档案」（INV-06）
        User u = new User();
        u.setId(uid);
        u.setLogin(sno);
        u.setPasswordHash(encoder.encode(INITIAL_PWD));
        u.setRole("student");
        u.setName(name);
        u.setSno(sno);
        u.setClassId(classId);
        userMapper.insert(u);

        Student s = new Student();
        s.setId(stuId);
        s.setSno(sno);
        s.setName(name);
        s.setClassId(classId);
        s.setUid(uid);
        studentMapper.insert(s);

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", stuId);
        item.put("sno", sno);
        item.put("name", name);
        item.put("classId", classId);
        item.put("className", cls.getName());
        item.put("uid", uid);
        Map<String, Object> account = new LinkedHashMap<>();
        account.put("login", sno);
        account.put("initialPassword", INITIAL_PWD);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("item", item);
        data.put("account", account);
        return ApiResult.ok(data, "学生已添加");
    }
    @Override
    @Transactional
    public ApiResult patch(String id, Map<String, Object> body) {
        boolean hasName = body != null && body.containsKey("name");
        boolean hasSno = body != null && body.containsKey("sno");
        boolean hasClassId = body != null && body.containsKey("classId");
        String name = hasName ? jsTrim(body.get("name")) : null;
        String sno = hasSno ? jsTrim(body.get("sno")) : null;
        String classId = hasClassId ? jsTrim(body.get("classId")) : null;

        Student stu = studentMapper.selectById(id);
        if (stu == null) {
            throw new ApiException("NOT_FOUND", "学生不存在");
        }

        if (hasName && name.isEmpty()) {
            throw new ApiException("EMPTY", "请输入姓名", Map.of("field", "name"));
        }
        if (hasName && name.length() > 20) {
            throw new ApiException("INVALID", "姓名最多 20 字", Map.of("field", "name"));
        }
        if (hasSno && !sno.equals(stu.getSno())) {
            if (!SNO_RE.matcher(sno).matches()) {
                throw new ApiException("INVALID", "学号须为 8–12 位数字", Map.of("field", "sno"));
            }
            // 登录名即学号：users.login 全局唯一，这里查重即新学号查重
            User dup = userMapper.selectOne(new LambdaQueryWrapper<User>()
                    .eq(User::getLogin, sno).ne(User::getId, stu.getUid()).last("LIMIT 1"));
            if (dup != null) {
                throw new ApiException("DUPLICATE", "学号 " + sno + " 已被其他学生使用", Map.of("field", "sno"));
            }
        }
        if (hasClassId && !classId.equals(stu.getClassId())) {
            if (classMapper.selectById(classId) == null) {
                throw new ApiException("NOT_FOUND", "目标班级不存在", Map.of("field", "classId"));
            }
        }

        String newName = hasName ? name : stu.getName();
        String newSno = hasSno ? sno : stu.getSno();
        String newClassId = hasClassId ? classId : stu.getClassId();

        // id 是稳定内部标识：改学号只动业务键 sno 与登录名 users.login，历史引用不受影响（INV-02）
        Student su = new Student();
        su.setId(id);
        su.setSno(newSno);
        su.setName(newName);
        su.setClassId(newClassId);
        studentMapper.updateById(su);

        User uu = new User();
        uu.setId(stu.getUid());
        uu.setLogin(newSno);
        uu.setSno(newSno);
        uu.setName(newName);
        uu.setClassId(newClassId);
        userMapper.updateById(uu);

        StudentRow after = studentMapper.selectOneRow(id);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("item", toStudentView(after));
        return ApiResult.ok(data, "学生资料已更新");
    }
    @Override
    @Transactional
    public ApiResult delete(String id) {
        Student stu = studentMapper.selectById(id);
        if (stu == null) {
            throw new ApiException("NOT_FOUND", "学生不存在");
        }

        // 第一道：任何成绩单里有非空分数（0 分也是分数，score IS NULL 才是未录入）
        Long scored = scoreRowMapper.countScoredCourses(id);
        long scoredCount = scored == null ? 0 : scored;
        if (scoredCount > 0) {
            throw new ApiException("IN_USE",
                    "删除被拒绝：该学生已有 " + scoredCount + " 门课程存在成绩记录。为防止历史成绩失去归属，本次删除已取消。",
                    Map.of("scoredCourses", scoredCount));
        }

        // 第二道（S09-AC-02「已加入课程」）：还没成绩但已在课程分组里
        Long eng = enrollmentMapper.countByStudent(id);
        long engCount = eng == null ? 0 : eng;
        if (engCount > 0) {
            throw new ApiException("IN_USE",
                    "删除被拒绝：该学生已加入 " + engCount + " 门课程，请先将其移出课程。",
                    Map.of("enrollmentCount", engCount));
        }

        // 显式两条 DELETE（先子后父），同一事务；不依赖级联方向
        studentMapper.deleteById(id);
        userMapper.deleteById(stu.getUid());
        return ApiResult.ok(null, "学生已删除");
    }
}