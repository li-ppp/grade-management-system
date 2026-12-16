package com.example.grade.mapper;

import com.example.grade.query.MeScoreRow;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

/** 学生本人成绩（INV-08：只按 session uid 查，不接受任何 studentId 入参）。 */
public interface MeMapper {

    @Select("""
            SELECT e.course_id AS courseId, c.code AS courseCode, c.name AS courseName,
                   cl.name AS className, t.name AS teacherName, s.status AS status,
                   s.confirmed_at AS confirmedAt, r.score AS score
              FROM enrollments e
              JOIN courses c ON c.id = e.course_id
              JOIN classes cl ON cl.id = e.joined_class_id
              JOIN users t    ON t.id = c.teacher_uid
              LEFT JOIN scoresheets s ON s.course_id = e.course_id AND s.class_id = e.joined_class_id
              LEFT JOIN score_rows  r ON r.sheet_id = s.id AND r.student_id = e.student_id
             WHERE e.student_id = (SELECT id FROM students WHERE uid = #{uid} LIMIT 1)
             ORDER BY c.code
            """)
    List<MeScoreRow> selectMyScores(@Param("uid") String uid);
}