package com.example.grade.query;

/** 学生列表行。enrolled 仅 courseId 查询时由 SQL 产出。 */
public class StudentRow {
    private String id;
    private String sno;
    private String name;
    private String classId;
    private String uid;
    private String login;
    private String className;
    private Integer enrolled;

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
    public String getLogin() { return login; }
    public void setLogin(String login) { this.login = login; }
    public String getClassName() { return className; }
    public void setClassName(String className) { this.className = className; }
    public Integer getEnrolled() { return enrolled; }
    public void setEnrolled(Integer enrolled) { this.enrolled = enrolled; }
}
