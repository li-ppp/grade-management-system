package com.example.grade.query;

import java.time.LocalDateTime;

/** 课程列表聚合行（一次查询不出 N+1）。 */
public class CourseAggRow {
    private String id;
    private String code;
    private String name;
    private String teacherUid;
    private LocalDateTime createdAt;
    private Long memberCount;
    private Long classCount;
    private Long scoredCount;
    private Long failedCount;
    private Long confirmedCount;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getTeacherUid() { return teacherUid; }
    public void setTeacherUid(String teacherUid) { this.teacherUid = teacherUid; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public Long getMemberCount() { return memberCount; }
    public void setMemberCount(Long memberCount) { this.memberCount = memberCount; }
    public Long getClassCount() { return classCount; }
    public void setClassCount(Long classCount) { this.classCount = classCount; }
    public Long getScoredCount() { return scoredCount; }
    public void setScoredCount(Long scoredCount) { this.scoredCount = scoredCount; }
    public Long getFailedCount() { return failedCount; }
    public void setFailedCount(Long failedCount) { this.failedCount = failedCount; }
    public Long getConfirmedCount() { return confirmedCount; }
    public void setConfirmedCount(Long confirmedCount) { this.confirmedCount = confirmedCount; }
}
