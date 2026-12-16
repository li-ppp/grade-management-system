package com.example.grade.service.impl;

import com.example.grade.common.ApiResult;
import com.example.grade.common.ReqUtil;
import com.example.grade.mapper.MeMapper;
import com.example.grade.query.MeScoreRow;
import com.example.grade.service.MeService;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class MeServiceImpl implements MeService {

    private final MeMapper meMapper;

    public MeServiceImpl(MeMapper meMapper) {
        this.meMapper = meMapper;
    }

    @Override
    public ApiResult scores(String uid) {
        List<Map<String, Object>> list = new ArrayList<>();
        for (MeScoreRow r : meMapper.selectMyScores(uid)) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("courseId", r.getCourseId());
            item.put("courseCode", r.getCourseCode());
            item.put("courseName", r.getCourseName());
            // 加入时班级：JOIN 的是 joined_class_id 对应的 classes，不是 students.class_id（INV-02）
            item.put("className", r.getClassName());
            item.put("teacherName", r.getTeacherName());
            String status = r.getStatus() == null || r.getStatus().isEmpty() ? "draft" : r.getStatus();
            item.put("status", status);
            // 条件加字段：只有确认过的对象才带分数与公布时间（INV-04；0 分也要如实带上，INV-01）
            if ("confirmed".equals(status)) {
                item.put("score", r.getScore() == null ? 0 : ReqUtil.num(r.getScore()));
                item.put("confirmedAt", ReqUtil.fmt(r.getConfirmedAt()));
            }
            list.add(item);
        }
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("list", list);
        return ApiResult.ok(data, "操作成功");
    }
}