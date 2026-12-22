-- ============================================================
-- 高校学生成绩管理系统 · 表结构
-- 执行方式：npm run db:init（脚本会先跑本文件，再写入种子数据）
-- 注意：本文件含 DROP TABLE，仅用于开发环境重置
-- ============================================================

CREATE DATABASE IF NOT EXISTS `grade_system`
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

USE `grade_system`;

/* 删除顺序：先删依赖方，再删被依赖方 */
DROP TABLE IF EXISTS `score_rows`;
DROP TABLE IF EXISTS `scoresheets`;
DROP TABLE IF EXISTS `enrollments`;
DROP TABLE IF EXISTS `courses`;
DROP TABLE IF EXISTS `students`;
DROP TABLE IF EXISTS `classes`;
DROP TABLE IF EXISTS `users`;

/* ---------- 账号 ---------- */
CREATE TABLE `users` (
  `id`            VARCHAR(32)  NOT NULL COMMENT '账号主键 acc_t01 / acc_<学号>',
  `login`         VARCHAR(64)  NOT NULL COMMENT '登录名；学生即学号',
  `password_hash` VARCHAR(100) NOT NULL COMMENT 'bcrypt 哈希，禁止存明文',
  `role`          ENUM('teacher','student') NOT NULL,
  `name`          VARCHAR(32)  NOT NULL,
  `sno`           VARCHAR(32)  NULL COMMENT '仅学生',
  `class_id`      VARCHAR(32)  NULL COMMENT '仅学生，档案冗余，便于会话期直接取',
  `title`         VARCHAR(32)  NULL COMMENT '仅教师，如「任课教师」',
  `created_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_login` (`login`)
  /* 冗余索引 idx_users_role 已删（B3）：全库查询只走主键 / uk_users_login，无按 role 过滤的场景 */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='账号（教师 + 学生，学生建档即建号）';

/* ---------- 班级 ---------- */
CREATE TABLE `classes` (
  `id`         VARCHAR(32) NOT NULL,
  `name`       VARCHAR(64) NOT NULL,
  `dept`       VARCHAR(64) NULL,
  `grade`      VARCHAR(16) NULL,
  `created_at` DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_classes_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='班级：删除前必须检查学生与课程成员引用';

/* ---------- 学生档案 ---------- */
CREATE TABLE `students` (
  `id`         VARCHAR(40) NOT NULL COMMENT 'stu_<学号>',
  `sno`        VARCHAR(32) NOT NULL,
  `name`       VARCHAR(32) NOT NULL,
  `class_id`   VARCHAR(32) NOT NULL,
  `uid`        VARCHAR(32) NOT NULL COMMENT '对应账号，与档案一一对应',
  `created_at` DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_students_sno` (`sno`),
  UNIQUE KEY `uk_students_uid` (`uid`),
  KEY `idx_students_class` (`class_id`),
  CONSTRAINT `fk_students_class` FOREIGN KEY (`class_id`) REFERENCES `classes` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_students_user`  FOREIGN KEY (`uid`)      REFERENCES `users` (`id`)   ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='学生档案；建档必建号，删除同进同退';

/* ---------- 课程 ---------- */
CREATE TABLE `courses` (
  `id`          VARCHAR(32) NOT NULL,
  `code`        VARCHAR(32) NOT NULL COMMENT '课程代码，全局唯一，创建后不可改',
  `name`        VARCHAR(64) NOT NULL,
  `teacher_uid` VARCHAR(32) NOT NULL COMMENT '创建即归属，之后不可改（Q01 未决）',
  `created_at`  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_courses_code` (`code`),
  KEY `idx_courses_teacher` (`teacher_uid`),
  CONSTRAINT `fk_courses_teacher` FOREIGN KEY (`teacher_uid`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='课程；教师只能读写 teacher_uid = 本人 的课程';

/* ---------- 课程成员 ---------- */
CREATE TABLE `enrollments` (
  `id`              VARCHAR(64) NOT NULL COMMENT 'en_<courseId>_<sno>',
  `course_id`       VARCHAR(32) NOT NULL,
  `student_id`      VARCHAR(40) NOT NULL,
  `joined_class_id` VARCHAR(32) NOT NULL COMMENT '加入那一刻的班级，之后学生转班也不改（INV-02）',
  `joined_at`       DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_enroll_course_student` (`course_id`, `student_id`),
  KEY `idx_enroll_class` (`joined_class_id`),
  KEY `idx_enroll_student` (`student_id`),
  CONSTRAINT `fk_enroll_course`  FOREIGN KEY (`course_id`)       REFERENCES `courses` (`id`)  ON DELETE CASCADE,
  CONSTRAINT `fk_enroll_student` FOREIGN KEY (`student_id`)      REFERENCES `students` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_enroll_class`   FOREIGN KEY (`joined_class_id`) REFERENCES `classes` (`id`)  ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='课程成员；joined_class_id 决定成绩单分组';

/* ---------- 成绩单（粒度：课程 + 加入班级） ---------- */
CREATE TABLE `scoresheets` (
  `id`           VARCHAR(64) NOT NULL COMMENT 'sh_<courseId>_<classId>',
  `course_id`    VARCHAR(32) NOT NULL,
  `class_id`     VARCHAR(32) NOT NULL,
  `status`       ENUM('draft','confirmed') NOT NULL DEFAULT 'draft',
  `version`      INT         NOT NULL DEFAULT 1 COMMENT '每次保存 +1，用于并发校验（INV-05）',
  `confirmed_at` DATETIME    NULL,
  `updated_at`   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_sheet_course_class` (`course_id`, `class_id`),
  CONSTRAINT `fk_sheet_course` FOREIGN KEY (`course_id`) REFERENCES `courses` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sheet_class`  FOREIGN KEY (`class_id`)  REFERENCES `classes` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='一班一单；confirmed 后只读';

/* ---------- 成绩行 ---------- */
CREATE TABLE `score_rows` (
  `id`         BIGINT      NOT NULL AUTO_INCREMENT,
  `sheet_id`   VARCHAR(64) NOT NULL,
  `student_id` VARCHAR(40) NOT NULL,
  `score`      DECIMAL(5,1) NULL COMMENT 'NULL = 未录入；0 是有效分（INV-01）',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_row_sheet_student` (`sheet_id`, `student_id`),
  KEY `idx_row_student` (`student_id`),
  CONSTRAINT `fk_row_sheet`   FOREIGN KEY (`sheet_id`)   REFERENCES `scoresheets` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_row_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`id`)  ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='分数行；DECIMAL(5,1) 支持一位小数';
