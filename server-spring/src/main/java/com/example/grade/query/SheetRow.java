package com.example.grade.query;

import java.time.LocalDateTime;

/** 成绩单行（不含行集合）。 */
public class SheetRow {
    private String id;
    private String status;
    private Integer version;
    private LocalDateTime confirmedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }
    public LocalDateTime getConfirmedAt() { return confirmedAt; }
    public void setConfirmedAt(LocalDateTime confirmedAt) { this.confirmedAt = confirmedAt; }
}