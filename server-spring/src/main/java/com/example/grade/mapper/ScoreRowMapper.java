package com.example.grade.mapper;

import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/** score_rows：课程删除清理、「有成绩」判定与暂存写入。 */
public interface ScoreRowMapper {

    @Delete("DELETE FROM score_rows WHERE sheet_id IN (SELECT id FROM scoresheets WHERE course_id = #{courseId})")
    int deleteByCourseSheets(@Param("courseId") String courseId);

    @Select("SELECT COUNT(DISTINCT sh.course_id) FROM score_rows r JOIN scoresheets sh ON sh.id = r.sheet_id WHERE r.student_id = #{studentId} AND r.score IS NOT NULL")
    Long countScoredCourses(@Param("studentId") String studentId);

    @Select("SELECT COUNT(*) FROM score_rows r JOIN scoresheets sh ON sh.id = r.sheet_id WHERE sh.course_id = #{courseId} AND r.student_id = #{studentId} AND r.score IS NOT NULL")
    Long countScoredSheets(@Param("courseId") String courseId, @Param("studentId") String studentId);

    /* score 可为 NULL：显式 jdbcType，避免 MyBatis 对 null 参数报 jdbcType 错误 */
    @Insert("INSERT INTO score_rows (sheet_id, student_id, score) VALUES (#{sheetId}, #{studentId}, #{score,jdbcType=DECIMAL}) ON DUPLICATE KEY UPDATE score = VALUES(score)")
    int upsertScore(@Param("sheetId") String sheetId, @Param("studentId") String studentId, @Param("score") Double score);
}