package com.example.grade.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.example.grade.entity.Student;
import com.example.grade.query.StudentRow;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

/** students：MP 单表 + 动态条件列表（含可选 enrolled 子查询）。 */
public interface StudentMapper extends BaseMapper<Student> {

    @Select("""
            <script>
            SELECT COUNT(*) FROM students s
            <where>
              <if test="classId != null"> AND s.class_id = #{classId}</if>
              <if test="keyword != null"> AND (s.sno LIKE #{kw} OR s.name LIKE #{kw})</if>
            </where>
            </script>
            """)
    Long countList(@Param("classId") String classId, @Param("keyword") String keyword, @Param("kw") String kw);

    @Select("""
            <script>
            SELECT s.id, s.sno, s.name, s.class_id, s.uid, u.login, c.name AS className
            <if test="courseId != null"> , EXISTS(SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.course_id = #{courseId}) AS enrolled</if>
              FROM students s
              JOIN classes c ON c.id = s.class_id
              JOIN users u ON u.id = s.uid
            <where>
              <if test="classId != null"> AND s.class_id = #{classId}</if>
              <if test="keyword != null"> AND (s.sno LIKE #{kw} OR s.name LIKE #{kw})</if>
            </where>
             ORDER BY s.sno
             LIMIT #{limit} OFFSET #{offset}
            </script>
            """)
    List<StudentRow> selectRows(@Param("classId") String classId, @Param("keyword") String keyword,
                                @Param("kw") String kw, @Param("courseId") String courseId,
                                @Param("limit") long limit, @Param("offset") long offset);

    @Select("SELECT s.id, s.sno, s.name, s.class_id, s.uid, u.login, c.name AS className FROM students s JOIN classes c ON c.id = s.class_id JOIN users u ON u.id = s.uid WHERE s.id = #{id}")
    StudentRow selectOneRow(@Param("id") String id);

    @Select("SELECT id, sno, name FROM students WHERE class_id = #{classId} ORDER BY sno")
    List<StudentRow> selectByClass(@Param("classId") String classId);
}