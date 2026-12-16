package com.example.grade.query;

import java.math.BigDecimal;

/** 统计页不及格名单行。 */
public class FailedStudentRow {
    private String sno;
    private String name;
    private String className;
    private BigDecimal score;

    public String getSno() { return sno; }
    public void setSno(String sno) { this.sno = sno; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getClassName() { return className; }
    public void setClassName(String className) { this.className = className; }
    public BigDecimal getScore() { return score; }
    public void setScore(BigDecimal score) { this.score = score; }
}