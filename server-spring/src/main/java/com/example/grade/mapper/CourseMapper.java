package com.example.grade.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.example.grade.entity.Course;
import com.example.grade.query.ClassStatRow;
import com.example.grade.query.CourseAggRow;
import com.example.grade.query.CourseGroupRow;
import com.example.grade.query.FailedStudentRow;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

/** courses：MP 单表 + 聚合/统计的参数化注解 SQL（复杂查询不交给自动生成）。 */
public interface CourseMapper extends BaseMapper<Course> {

    @Select("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) AS n FROM courses WHERE id LIKE 'crs%'")
    Long selectMaxNo();

    @Select("""
            <script>
            SELECT c.id, c.code, c.name, c.teacher_uid, c.created_at,
                   COUNT(e.id) AS member_count,
                   COUNT(DISTINCT e.joined_class_id) AS class_count,
                   COALESCE(SUM(r.score IS NOT NULL), 0) AS scored_count,
                   COALESCE(SUM(r.score IS NOT NULL AND r.score &lt; 60), 0) AS failed_count,
                   COALESCE(SUM(sh.status = 'confirmed'), 0) AS confirmed_count
              FROM courses c
              LEFT JOIN enrollments e
                     ON e.course_id = c.id
              LEFT JOIN scoresheets sh
                     ON sh.course_id = e.course_id AND sh.class_id = e.joined_class_id
              LEFT JOIN score_rows r
                     ON r.sheet_id = sh.id AND r.student_id = e.student_id
             WHERE c.teacher_uid = #{uid}
             GROUP BY c.id, c.code, c.name, c.teacher_uid, c.created_at
             ORDER BY c.created_at, c.id
            </script>
            """)
    List<CourseAggRow> selectAggList(@Param("uid") String uid);

    @Select("""
            <script>
            SELECT c.id, c.code, c.name, c.teacher_uid, c.created_at,
                   (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS member_count,
                   (SELECT COUNT(DISTINCT e.joined_class_id) FROM enrollments e WHERE e.course_id = c.id) AS class_count,
                   (SELECT COUNT(*) FROM score_rows r
                      JOIN scoresheets sh ON sh.id = r.sheet_id
                     WHERE sh.course_id = c.id AND r.score IS NOT NULL) AS scored_count,
                   (SELECT COUNT(*) FROM score_rows r
                      JOIN scoresheets sh ON sh.id = r.sheet_id
                     WHERE sh.course_id = c.id AND r.score IS NOT NULL AND r.score &lt; 60) AS failed_count,
                   (SELECT COUNT(*) FROM enrollments e
                      JOIN scoresheets sh ON sh.course_id = e.course_id AND sh.class_id = e.joined_class_id
                     WHERE e.course_id = c.id AND sh.status = 'confirmed') AS confirmed_count
              FROM courses c WHERE c.id = #{courseId} LIMIT 1
            </script>
            """)
    CourseAggRow selectDetail(@Param("courseId") String courseId);

    @Select("""
            <script>
            SELECT e.joined_class_id AS classId, cl.name AS className,
                   COUNT(*) AS memberCount, sh.status AS sheetStatus
              FROM enrollments e
              JOIN classes cl ON cl.id = e.joined_class_id
              LEFT JOIN scoresheets sh
                     ON sh.course_id = e.course_id AND sh.class_id = e.joined_class_id
             WHERE e.course_id = #{courseId}
             GROUP BY e.joined_class_id, cl.name, sh.status
             ORDER BY e.joined_class_id
            </script>
            """)
    List<CourseGroupRow> selectGroups(@Param("courseId") String courseId);

    @Select("""
            <script>
            SELECT e.joined_class_id AS classId, cl.name AS className,
                   COUNT(*) AS memberCount,
                   COALESCE(SUM(r.score IS NULL), 0) AS unrecorded,
                   COALESCE(SUM(r.score IS NOT NULL AND r.score &lt; 60), 0) AS failed,
                   COALESCE(SUM(r.score IS NOT NULL AND r.score &gt;= 80), 0) AS band80100,
                   COALESCE(SUM(r.score IS NOT NULL AND r.score &gt;= 60 AND r.score &lt; 80), 0) AS band6079,
                   sh.status AS sheetStatus
              FROM enrollments e
              JOIN classes cl ON cl.id = e.joined_class_id
              LEFT JOIN scoresheets sh
                     ON sh.course_id = e.course_id AND sh.class_id = e.joined_class_id
              LEFT JOIN score_rows r
                     ON r.sheet_id = sh.id AND r.student_id = e.student_id
             WHERE e.course_id = #{courseId}
             GROUP BY e.joined_class_id, cl.name, sh.status
             ORDER BY e.joined_class_id
            </script>
            """)
    List<ClassStatRow> selectClassStats(@Param("courseId") String courseId);

    @Select("""
            <script>
            SELECT s.sno, s.name, cl.name AS className, r.score
              FROM score_rows r
              JOIN scoresheets sh ON sh.id = r.sheet_id
              JOIN students s ON s.id = r.student_id
              JOIN classes cl ON cl.id = sh.class_id
             WHERE sh.course_id = #{courseId} AND r.score IS NOT NULL AND r.score &lt; 60
             ORDER BY s.sno
            </script>
            """)
    List<FailedStudentRow> selectFailedStudents(@Param("courseId") String courseId);
}