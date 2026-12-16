package com.example.grade.query;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** 课程成员行（分组按 joined_class_id，INV-02）。 */
public class MemberRow {
    private String enrollmentId;
    private LocalDateTime joinedAt;
    private String joinedClassId;
    private String studentId;
    private String sno;
    private String name;
    private String className;
    private BigDecimal score;
    private String sheetStatus;

    public String getEnrollmentId() { return enrollmentId; }
    public void setEnrollmentId(String enrollmentId) { this.enrollmentId = enrollmentId; }
    public LocalDateTime getJoinedAt() { return joinedAt; }
    public void setJoinedAt(LocalDateTime joinedAt) { this.joinedAt = joinedAt; }
    public String getJoinedClassId() { return joinedClassId; }
    public void setJoinedClassId(String joinedClassId) { this.joinedClassId = joinedClassId; }
    public String getStudentId() { return studentId; }
    public void setStudentId(String studentId) { this.studentId = studentId; }
    public String getSno() { return sno; }
    public void setSno(String sno) { this.sno = sno; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getClassName() { return className; }
    public void setClassName(String className) { this.className = className; }
    public BigDecimal getScore() { return score; }
    public void setScore(BigDecimal score) { this.score = score; }
    public String getSheetStatus() { return sheetStatus; }
    public void setSheetStatus(String sheetStatus) { this.sheetStatus = sheetStatus; }
}