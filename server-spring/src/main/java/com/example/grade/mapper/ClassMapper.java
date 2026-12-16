package com.example.grade.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.example.grade.entity.ClassEntity;
import com.example.grade.query.ClassRow;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

/** classes：MP 单表 + 列表/计数。 */
public interface ClassMapper extends BaseMapper<ClassEntity> {

    @Select("SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) AS n FROM classes WHERE id LIKE 'cls%'")
    Long selectMaxNo();

    @Select("""
            <script>
            SELECT c.id, c.name, c.dept, c.grade,
                   (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS studentCount
              FROM classes c
            <if test="keyword != null"> WHERE c.name LIKE #{kw}</if>
             ORDER BY c.id
            </script>
            """)
    List<ClassRow> selectRows(@Param("keyword") String keyword, @Param("kw") String kw);

    @Select("SELECT c.id, c.name, c.dept, c.grade, (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS studentCount FROM classes c WHERE c.id = #{id}")
    ClassRow selectOneRow(@Param("id") String id);
}