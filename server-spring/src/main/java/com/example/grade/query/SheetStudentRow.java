package com.example.grade.query;

import java.math.BigDecimal;

/** 成绩单内的学生行 / 成员齐备校验行 / 导出行，三者共用。 */
public class SheetStudentRow {
    private String studentId;
    private String sno;
    private String name;
    private BigDecimal score;

    public String getStudentId() { return studentId; }
    public void setStudentId(String studentId) { this.studentId = studentId; }
    public String getSno() { return sno; }
    public void setSno(String sno) { this.sno = sno; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public BigDecimal getScore() { return score; }
    public void setScore(BigDecimal score) { this.score = score; }
}