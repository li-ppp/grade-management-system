package com.example.grade.service.impl;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.example.grade.common.ApiException;
import com.example.grade.common.ApiResult;
import com.example.grade.common.ReqUtil;
import com.example.grade.entity.ClassEntity;
import com.example.grade.mapper.ClassMapper;
import com.example.grade.mapper.EnrollmentMapper;
import com.example.grade.query.ClassRow;
import com.example.grade.service.ClassService;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class ClassServiceImpl implements ClassService {

    private final ClassMapper classMapper;

    private final EnrollmentMapper enrollmentMapper;

    public ClassServiceImpl(ClassMapper classMapper, EnrollmentMapper enrollmentMapper) {
        this.classMapper = classMapper;
        this.enrollmentMapper = enrollmentMapper;
    }

    private static Map<String, Object> toClassView(ClassRow r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("name", r.getName());
        m.put("dept", r.getDept());
        m.put("grade", r.getGrade());
        m.put("studentCount", r.getStudentCount() == null ? 0 : r.getStudentCount());
        return m;
    }

    @Override
    public ApiResult list(String keyword) {
        String kw = keyword == null ? null : keyword.trim();
        String like = (kw == null || kw.isEmpty()) ? null : "%" + kw + "%";
        List<Map<String, Object>> list = new ArrayList<>();
        for (ClassRow r : classMapper.selectRows(kw == null || kw.isEmpty() ? null : kw, like)) {
            list.add(toClassView(r));
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("list", list);
        data.put("total", list.size());
        return ApiResult.ok(data, "操作成功");
    }

    @Override
    public ApiResult create(Map<String, Object> body) {
        String name = ReqUtil.trim(body == null ? null : body.get("name"));
        String dept = ReqUtil.trim(body == null ? null : body.get("dept"));
        String grade = ReqUtil.trim(body == null ? null : body.get("grade"));

        if (name.isEmpty()) {
            throw new ApiException("EMPTY", "请输入班级名称", Map.of("field", "name"));
        }
        if (name.length() > 30) {
            throw new ApiException("INVALID", "班级名称最多 30 字", Map.of("field", "name"));
        }

        ClassEntity dup = classMapper.selectOne(
                new LambdaQueryWrapper<ClassEntity>().eq(ClassEntity::getName, name).last("LIMIT 1"));
        if (dup != null) {
            throw new ApiException("DUPLICATE", "班级名称「" + name + "」已存在", Map.of("field", "name"));
        }

        // 编号 cls_ + 两位序号（MAX+1）。并发撞主键由 GlobalExceptionHandler 兜底转 409 DUPLICATE
        Long n = classMapper.selectMaxNo();
        String id = "cls_" + ReqUtil.pad2((n == null ? 0 : n) + 1);

        ClassEntity c = new ClassEntity();
        c.setId(id);
        c.setName(name);
        c.setDept(dept.isEmpty() ? null : dept);
        c.setGrade(grade.isEmpty() ? null : grade);
        classMapper.insert(c);

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", id);
        item.put("name", name);
        item.put("dept", dept.isEmpty() ? null : dept);
        item.put("grade", grade.isEmpty() ? null : grade);
        item.put("studentCount", 0);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("item", item);
        return ApiResult.ok(data, "班级已创建");
    }
    @Override
    public ApiResult rename(String id, Map<String, Object> body) {
        String name = ReqUtil.trim(body == null ? null : body.get("name"));

        ClassEntity row = classMapper.selectById(id);
        if (row == null) {
            throw new ApiException("NOT_FOUND", "班级不存在", Map.of("field", "name"));
        }
        if (name.isEmpty()) {
            throw new ApiException("EMPTY", "请输入班级名称", Map.of("field", "name"));
        }
        if (name.length() > 30) {
            throw new ApiException("INVALID", "班级名称最多 30 字", Map.of("field", "name"));
        }

        // 与「其他班级」重名才拒绝；改回自己的原名是无害操作
        ClassEntity dup = classMapper.selectOne(new LambdaQueryWrapper<ClassEntity>()
                .eq(ClassEntity::getName, name).ne(ClassEntity::getId, id).last("LIMIT 1"));
        if (dup != null) {
            throw new ApiException("DUPLICATE", "班级名称「" + name + "」已被其他班级使用", Map.of("field", "name"));
        }

        ClassEntity update = new ClassEntity();
        update.setId(id);
        update.setName(name);
        classMapper.updateById(update);
        ClassRow after = classMapper.selectOneRow(id);
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("item", toClassView(after));
        return ApiResult.ok(data, "班级已重命名");
    }

    @Override
    public ApiResult delete(String id) {
        /* 一次查询同时完成「存在性」与「学生数」判断（selectOneRow 自带 studentCount），省一次往返 */
        ClassRow cur = classMapper.selectOneRow(id);
        if (cur == null) {
            throw new ApiException("NOT_FOUND", "班级不存在");
        }

        // 第一道：还有学生
        long stuCount = cur.getStudentCount() == null ? 0 : cur.getStudentCount();
        if (stuCount > 0) {
            throw new ApiException("IN_USE",
                    "删除被拒绝：该班级仍有 " + stuCount + " 名学生。为防止学生失去班级归属，本次删除已取消。",
                    Map.of("studentCount", stuCount));
        }

        // 第二道：人数为 0 但历史课程分组仍引用（enrollments.joined_class_id 永不迁移）
        long engCount = enrollmentMapper.countByJoinedClass(id);
        if (engCount > 0) {
            throw new ApiException("IN_USE",
                    "删除被拒绝：该班级没有学生，但 " + engCount + " 个历史课程分组在引用它。为防止历史成绩失去归属，本次删除已取消。",
                    Map.of("courseCount", engCount));
        }

        classMapper.deleteById(id);
        return ApiResult.ok(null, "班级已删除");
    }

}