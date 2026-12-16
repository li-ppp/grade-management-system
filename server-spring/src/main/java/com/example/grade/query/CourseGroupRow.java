package com.example.grade.query;

/** 课程详情的按班分组行。 */
public class CourseGroupRow {
    private String classId;
    private String className;
    private Long memberCount;
    private String sheetStatus;

    public String getClassId() { return classId; }
    public void setClassId(String classId) { this.classId = classId; }
    public String getClassName() { return className; }
    public void setClassName(String className) { this.className = className; }
    public Long getMemberCount() { return memberCount; }
    public void setMemberCount(Long memberCount) { this.memberCount = memberCount; }
    public String getSheetStatus() { return sheetStatus; }
    public void setSheetStatus(String sheetStatus) { this.sheetStatus = sheetStatus; }
}
