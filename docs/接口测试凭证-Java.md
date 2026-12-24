== Java（Spring Boot）接口测试凭证 | 2026-12-24 | 后端 http://localhost:3000 ==

## 一、测试前基线（7 表计数）
users=18 students=16 classes=3 courses=4 enrollments=26 scoresheets=4 score_rows=20

## 二、主流程冒烟回归 smoke-api.mjs（零写库，12 断言）
```
PASS 登录：教师/学生/第二教师三账号
PASS 课程列表：张明本人 3 门（INV-07 不含 liwei 的 CS201）
PASS 课程详情：两组 + 成员 11
PASS 统计：11/2/5（2026-12-03 种子加稠不及格：吴磊 75→58）
PASS 成员列表 cls_01 6 人
PASS 已确认成绩单只读读取（confirmed v3）
PASS 草稿成绩单 v2 5 行
PASS 学生端：CS101 score=88 + CS102 无 score 键（INV-04）
PASS 越权：学生访问教师课程列表 → 403
PASS 越权：第二教师访问他人课程详情 → 403
PASS 越权：教师访问学生端 → 403
PASS 越权：伪造 token → 401

== 冒烟结果：12 PASS / 0 FAIL ==

```

## 三、全链路接口测试 java-api-test.mjs（TMP 造场 70 断言）
```

===== 1. 健康检查 / 认证 =====
PASS T01 健康检查 200 ok:true
PASS T02 教师登录成功（token + role=teacher）
PASS T03 登录口令错误 → 401 BAD_CREDENTIALS
PASS T04 登录缺参 → 400 EMPTY
PASS T05 无 token 访问业务接口 → 401 UNAUTHORIZED
PASS T06 伪造 token → 401 UNAUTHORIZED
PASS T07 GET /auth/me 返回当前用户
PASS T08 改密旧口令错 → 401 BAD_CREDENTIALS
PASS T09 改密新口令过短 → 422 INVALID（details.field=newPassword）
PASS T10 改密新旧相同 → 422 INVALID（不落库，基线不受影响）
PASS T11 登出 200 ok:true

===== 2. 班级业务流 =====
PASS T12 新建班级缺名 → 400 EMPTY
PASS T13 班级名超 30 字 → 422 INVALID
PASS T14 新建班级成功（含 dept/grade/studentCount=0）
PASS T15 班级重名 → 409 DUPLICATE
PASS T16 按关键词查班级命中 1 条
PASS T17 重命名班级成功
PASS T18 改不存在班级 → 404 NOT_FOUND

===== 3. 学生业务流 =====
PASS T19 学号含非数字 → 422 INVALID
PASS T20 建号成功：档案 + 账号同事务（initialPassword=123456）
PASS T21 学号重复 → 409 DUPLICATE
PASS T22 建第二个学生成功
PASS T23 关键词查学生命中 1 条（含 login 字段）
PASS T24 students 带 courseId 时返回 enrolled:false
PASS T25 新学生用初始口令登录成功（role=student）
PASS T26 新学生 /me/scores 空列表
PASS T27 改学号撞已有学号 → 409 DUPLICATE
PASS T28 改学号/姓名成功（主键不动只改业务键）

===== 4. 课程业务流 =====
PASS T29 第二教师登录成功
PASS T30 张明课程列表 3 门且不含 CS201（INV-07 隔离）
PASS T31 课程代码非法 → 422 INVALID
PASS T32 新建课程缺参 → 400 EMPTY
PASS T33 新建课程成功且小写自动转大写（code=TMPTST01，计数全 0）
PASS T34 课程代码重复 → 409 DUPLICATE
PASS T35 第二教师访问他人课程 → 403 FORBIDDEN
PASS T36 课程不存在 → 404 NOT_FOUND

===== 5. 成员业务流 =====
PASS T37 单独加入缺参 → 400 EMPTY
PASS T38 单独加入学生 1 成功（hasScore=false）
PASS T39 重复加入 → 409 DUPLICATE
PASS T40 按班加入：1 人入班（学生 1 已在课程 skipped）
PASS T41 成员列表 2 人（含 sno/name/className）

===== 6. 成绩录入与确认流 =====
PASS T42 GET 成绩单自动建单（draft v1，2 行按成员同步）
PASS T43 版本不符 → 409 CONFLICT（details.latestVersion，不覆盖）
PASS T44 分数超 0–100 → 422 INVALID（failures 定位到人）
PASS T45 学生不在分组 → 422 INVALID（整批不写）
PASS T46 超一位小数 → 422 INVALID
PASS T47 暂存成功（version+1=2，75.5/55 落库）
PASS T49 确认版本不符 → 409 CONFLICT（details.latestVersion=2）
PASS T48 空串清分 → score 变 null（0 是有效分、null 才是未录入）
PASS T50 有学生未录入确认 → 422 INVALID（failures 指名到人）
PASS T51 重新暂存 75.5（version 推进）
PASS T52 确认成功 → status=confirmed（之后只读）
PASS T53 已确认成绩单写 → 403 FORBIDDEN（接口层拒绝写，不只靠前端）
PASS T54 重复确认 → 403 FORBIDDEN

===== 7. 统计 / 导出 =====
PASS T55 统计：2 人 / 未录入 0 / 不及格 1（55 分）
PASS T56 统计 bands 分段（0-59=1，60-79=1，80-100=0）
PASS T57 不及格名单含 TMP李四 55
PASS T58 导出 CSV：text/csv + UTF-8 BOM + 表头 + 数据行
PASS T59 导出课程不存在 → 404 NOT_FOUND（JSON 信封）

===== 8. 学生端公布流 =====
PASS T60 建第二门 TMP 课程（用于 draft 不泄露验证）
PASS T61 学生 2 加入 TMP 课程 Y
PASS T62 课程 Y 建单 draft
PASS T63 课程 Y 暂存 draft 58 分（不及格草稿）
PASS T64 学生 1 查本人成绩：TMPTST01 已公布 score=75.5 + teacherName/className
PASS T65 学生 2 在已确认课程见到的是自己那行 55 分（不是他人 75.5，INV-08 只读本人）
PASS T66 INV-04：draft 课程项不带 score 键（不是 null 不是 0）

===== 9. 删除保护 =====
PASS T67 删有成绩成员 → 409 IN_USE（details.scoredSheets）
PASS T68 删有成员课程 → 409 IN_USE（details.memberCount=2）
PASS T69 删已选课学生 → 409 IN_USE（enrollmentCount≥1）
PASS T70 删有学生班级 → 409 IN_USE（studentCount=2）

===== 结果 =====
全链路结果：70 PASS / 0 FAIL

TMP 造场残留 ID（由外部 SQL 清场用）：
{
  "classId": "cls_04",
  "student1": "stu_99990001",
  "student2": "stu_99990002",
  "course1": "crs_05",
  "enroll1": "en_crs_05_99990001",
  "sheet1": "sh_crs_05_cls_04",
  "course2": "crs_06",
  "sheet2": "sh_crs_06_cls_04"
}

```

## 四、造场清场 SQL + 测试后基线核对

> TMP 造场（确认后的成绩单 API 层禁止删除，属正确的只读保护）由以下 SQL 按外键顺序清场：

```sql
DELETE FROM score_rows   WHERE sheet_id IN (SELECT id FROM scoresheets WHERE course_id IN (SELECT id FROM courses WHERE code LIKE 'TMP%'));
DELETE FROM score_rows   WHERE sheet_id IN (SELECT id FROM scoresheets WHERE class_id  IN (SELECT id FROM classes  WHERE name LIKE 'TMP%'));
DELETE FROM scoresheets  WHERE course_id IN (SELECT id FROM courses WHERE code LIKE 'TMP%');
DELETE FROM enrollments  WHERE course_id IN (SELECT id FROM courses WHERE code LIKE 'TMP%');
DELETE FROM enrollments  WHERE student_id IN (SELECT id FROM students WHERE sno LIKE '9999%');
DELETE FROM courses      WHERE code LIKE 'TMP%';
DELETE FROM students     WHERE sno LIKE '9999%';
DELETE FROM users        WHERE login LIKE '9999%' AND role='student';
DELETE FROM classes      WHERE name LIKE 'TMP%';
SELECT CONCAT('users=',(SELECT COUNT(*) FROM users),' students=',(SELECT COUNT(*) FROM students),
' classes=',(SELECT COUNT(*) FROM classes),' courses=',(SELECT COUNT(*) FROM courses),
' enrollments=',(SELECT COUNT(*) FROM enrollments),' scoresheets=',(SELECT COUNT(*) FROM scoresheets),
' score_rows=',(SELECT COUNT(*) FROM score_rows)) AS baseline_after_cleanup;
```

实际执行输出（与第一节基线逐项一致 → 零残留）：

```
baseline_after_cleanup
users=18 students=16 classes=3 courses=4 enrollments=26 scoresheets=4 score_rows=20
```

## 五、结论

- 主流程冒烟 12/12 PASS（零写库）
- 全链路 70/70 PASS（TMP 造场覆盖认证/班级/学生/课程/成员/录入/确认/导出/学生端/删除保护十个业务段，含全部指定反例错误码）
- 测试后 7 表基线与测试前逐项一致，TMP 数据零残留
- 首轮发现的 3 条 FAIL 均为测试脚本断言写错（版本号取错/查错学生/漏计一门课程），修正后复跑全过，后端零缺陷改动
