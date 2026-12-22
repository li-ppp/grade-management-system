package com.example.grade.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.example.grade.entity.Enrollment;
import com.example.grade.query.MemberRow;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Map;

/** enrollments：MP 单表 + 成员列表聚合（分组一律按 joined_class_id，绝不 join 学生当前班级）。 */
public interface EnrollmentMapper extends BaseMapper<Enrollment> {

    @Select("""
            <script>
            SELECT e.id AS enrollmentId, e.joined_at AS joinedAt, e.joined_class_id AS joinedClassId,
                   e.student_id AS studentId, s.sno, s.name, cl.name AS className,
                   r.score, sh.status AS sheetStatus
              FROM enrollments e
              JOIN students s ON s.id = e.student_id
              JOIN classes cl ON cl.id = e.joined_class_id
              LEFT JOIN scoresheets sh
                     ON sh.course_id = e.course_id AND sh.class_id = e.joined_class_id
              LEFT JOIN score_rows r
                     ON r.sheet_id = sh.id AND r.student_id = e.student_id
             WHERE e.course_id = #{courseId}
            <if test="classId != null"> AND e.joined_class_id = #{classId}</if>
             ORDER BY s.sno
             LIMIT #{limit} OFFSET #{offset}
            </script>
            """)
    List<MemberRow> selectMembers(@Param("courseId") String courseId, @Param("classId") String classId,
                                  @Param("limit") long limit, @Param("offset") long offset);

    @Select("""
            <script>
            SELECT COUNT(*) FROM enrollments e
             WHERE e.course_id = #{courseId}
            <if test="classId != null"> AND e.joined_class_id = #{classId}</if>
            </script>
            """)
    Long countMembers(@Param("courseId") String courseId, @Param("classId") String classId);

    @Select("SELECT COUNT(*) FROM enrollments WHERE student_id = #{studentId}")
    Long countByStudent(@Param("studentId") String studentId);

    @Select("SELECT student_id FROM enrollments WHERE course_id = #{courseId}")
    List<String> selectJoinedStudentIds(@Param("courseId") String courseId);

    @Select("SELECT id FROM enrollments WHERE course_id = #{courseId} AND student_id = #{studentId} LIMIT 1")
    String selectIdByCourseAndStudent(@Param("courseId") String courseId, @Param("studentId") String studentId);

    @Select("SELECT id, student_id AS studentId, joined_class_id AS joinedClassId FROM enrollments WHERE id = #{enrollmentId} AND course_id = #{courseId} LIMIT 1")
    Enrollment selectByIdAndCourse(@Param("enrollmentId") String enrollmentId, @Param("courseId") String courseId);

    @Select("SELECT COUNT(*) FROM enrollments WHERE joined_class_id = #{classId}")
    Long countByJoinedClass(@Param("classId") String classId);

    /* F7：按班整批加入一次多值 INSERT（id 在 Java 侧先拼好）；同一事务内任一行失败仍全量回滚 */
    @Insert("""
            <script>
            INSERT INTO enrollments (id, course_id, student_id, joined_class_id) VALUES
            <foreach collection="rows" item="r" separator=",">
              (#{r.id}, #{r.courseId}, #{r.studentId}, #{r.joinedClassId})
            </foreach>
            </script>
            """)
    int insertBatch(@Param("rows") List<Map<String, Object>> rows);
}