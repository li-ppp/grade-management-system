package com.example.grade.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

import java.time.LocalDateTime;

/** students 表实体（学生档案，与账号同进同退）。 */
@TableName("students")
public class Student {

    @TableId(value = "id", type = IdType.INPUT)
    private String id;
    private String sno;
    private String name;
    private String classId;
    private String uid;
    private LocalDateTime createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getSno() { return sno; }
    public void setSno(String sno) { this.sno = sno; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getClassId() { return classId; }
    public void setClassId(String classId) { this.classId = classId; }

    public String getUid() { return uid; }
    public void setUid(String uid) { this.uid = uid; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
}
