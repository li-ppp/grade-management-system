package com.example.grade.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

import java.time.LocalDateTime;

/** enrollments 表实体（课程成员；joined_class_id 决定成绩单分组，INV-02）。 */
@TableName("enrollments")
public class Enrollment {

    @TableId(value = "id", type = IdType.INPUT)
    private String id;
    private String courseId;
    private String studentId;
    private String joinedClassId;
    private LocalDateTime joinedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getCourseId() { return courseId; }
    public void setCourseId(String courseId) { this.courseId = courseId; }

    public String getStudentId() { return studentId; }
    public void setStudentId(String studentId) { this.studentId = studentId; }

    public String getJoinedClassId() { return joinedClassId; }
    public void setJoinedClassId(String joinedClassId) { this.joinedClassId = joinedClassId; }

    public LocalDateTime getJoinedAt() { return joinedAt; }
    public void setJoinedAt(LocalDateTime joinedAt) { this.joinedAt = joinedAt; }
}
