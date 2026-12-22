package com.example.grade.mapper;

import com.example.grade.query.SheetRow;
import com.example.grade.query.SheetStudentRow;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.util.List;

/** scoresheets + score_rows：行锁建单同步 / 版本推进 / 行集合维护 / 齐备校验取数。 */
public interface SheetMapper {

    @Select("SELECT id FROM scoresheets WHERE course_id = #{courseId} AND class_id = #{classId} AND status = 'confirmed' LIMIT 1")
    String selectConfirmedId(@Param("courseId") String courseId, @Param("classId") String classId);

    @Delete("DELETE FROM scoresheets WHERE course_id = #{courseId}")
    int deleteByCourse(@Param("courseId") String courseId);

    @Select("SELECT id, status, version, confirmed_at AS confirmedAt FROM scoresheets WHERE course_id = #{courseId} AND class_id = #{classId} LIMIT 1")
    SheetRow selectByCourseClass(@Param("courseId") String courseId, @Param("classId") String classId);

    /* 行锁版本：并发保存在这里排队（INV-05） */
    @Select("SELECT id, status, version, confirmed_at AS confirmedAt FROM scoresheets WHERE course_id = #{courseId} AND class_id = #{classId} LIMIT 1 FOR UPDATE")
    SheetRow selectForUpdate(@Param("courseId") String courseId, @Param("classId") String classId);

    @Insert("INSERT INTO scoresheets (id, course_id, class_id, status, version) VALUES (#{id}, #{courseId}, #{classId}, 'draft', 1)")
    int insertDraft(@Param("id") String id, @Param("courseId") String courseId, @Param("classId") String classId);

    @Select("SELECT student_id FROM enrollments WHERE course_id = #{courseId} AND joined_class_id = #{classId}")
    List<String> selectMemberIds(@Param("courseId") String courseId, @Param("classId") String classId);

    /* F10：确认齐备校验一条 SQL——成员 LEFT JOIN 成绩行，行缺失与 score NULL 都视为未录入 */
    @Select("""
            SELECT e.student_id AS studentId, s.sno, s.name
              FROM enrollments e
              JOIN students s ON s.id = e.student_id
              LEFT JOIN score_rows r
                     ON r.sheet_id = #{sheetId} AND r.student_id = e.student_id
             WHERE e.course_id = #{courseId} AND e.joined_class_id = #{classId}
               AND (r.student_id IS NULL OR r.score IS NULL)
             ORDER BY s.sno
            """)
    List<SheetStudentRow> selectUnrecordedMembers(@Param("sheetId") String sheetId, @Param("courseId") String courseId, @Param("classId") String classId);

    @Select("SELECT student_id FROM score_rows WHERE sheet_id = #{sheetId}")
    List<String> selectRowStudentIds(@Param("sheetId") String sheetId);

    /* F6：两条集合差集 SQL 替代逐行补/删（打开成绩单的同步行为与循环版语义一致） */
    @Insert("INSERT INTO score_rows (sheet_id, student_id, score) " +
            "SELECT #{sheetId}, e.student_id, NULL FROM enrollments e " +
            "WHERE e.course_id = #{courseId} AND e.joined_class_id = #{classId} " +
            "AND e.student_id NOT IN (SELECT student_id FROM score_rows WHERE sheet_id = #{sheetId})")
    int insertMissingRows(@Param("sheetId") String sheetId, @Param("courseId") String courseId, @Param("classId") String classId);

    @Delete("DELETE FROM score_rows WHERE sheet_id = #{sheetId} " +
            "AND student_id NOT IN (SELECT e.student_id FROM enrollments e " +
            "WHERE e.course_id = #{courseId} AND e.joined_class_id = #{classId})")
    int deleteOrphanRows(@Param("sheetId") String sheetId, @Param("courseId") String courseId, @Param("classId") String classId);

    @Select("""
            SELECT r.student_id AS studentId, s.sno, s.name, r.score
              FROM score_rows r JOIN students s ON s.id = r.student_id
             WHERE r.sheet_id = #{sheetId}
             ORDER BY s.sno
            """)
    List<SheetStudentRow> selectSheetRows(@Param("sheetId") String sheetId);

    @Select("""
            <script>
            SELECT s.id AS studentId, s.sno, s.name FROM students s
             WHERE s.id IN <foreach collection="ids" item="x" open="(" close=")" separator=",">#{x}</foreach>
            </script>
            """)
    List<SheetStudentRow> selectStudentsByIds(@Param("ids") List<String> ids);

    @Update("UPDATE scoresheets SET version = version + 1 WHERE id = #{id}")
    int incrementVersion(@Param("id") String id);

    @Update("UPDATE scoresheets SET status = 'confirmed', confirmed_at = NOW(), version = version + 1 WHERE id = #{id}")
    int confirmSheet(@Param("id") String id);
}