package com.example.grade.query;

/** 统计页按班聚合行（bands 为契约 §7 之外的追加字段）。 */
public class ClassStatRow {
    private String classId;
    private String className;
    private Long memberCount;
    private Long unrecorded;
    private Long failed;
    private Long band80100;
    private Long band6079;
    private String sheetStatus;

    public String getClassId() { return classId; }
    public void setClassId(String classId) { this.classId = classId; }
    public String getClassName() { return className; }
    public void setClassName(String className) { this.className = className; }
    public Long getMemberCount() { return memberCount; }
    public void setMemberCount(Long memberCount) { this.memberCount = memberCount; }
    public Long getUnrecorded() { return unrecorded; }
    public void setUnrecorded(Long unrecorded) { this.unrecorded = unrecorded; }
    public Long getFailed() { return failed; }
    public void setFailed(Long failed) { this.failed = failed; }
    public Long getBand80100() { return band80100; }
    public void setBand80100(Long band80100) { this.band80100 = band80100; }
    public Long getBand6079() { return band6079; }
    public void setBand6079(Long band6079) { this.band6079 = band6079; }
    public String getSheetStatus() { return sheetStatus; }
    public void setSheetStatus(String sheetStatus) { this.sheetStatus = sheetStatus; }
}