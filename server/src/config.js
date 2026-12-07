/* ============================================================
 * config.js —— 环境变量集中读取处
 * 其它文件一律 import 这里，不许直接读 process.env
 * ============================================================ */
import 'dotenv/config';

function required(name, fallback) {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    throw new Error(`缺少环境变量 ${name}，请复制 .env.example 为 .env 并填写`);
  }
  return v;
}

export const config = {
  port: Number(process.env.PORT || 3000),

  db: {
    host: required('DB_HOST', '127.0.0.1'),
    port: Number(process.env.DB_PORT || 3306),
    user: required('DB_USER', 'root'),
    password: process.env.DB_PASSWORD || '',
    database: required('DB_NAME', 'grade_system'),
    charset: 'utf8mb4',
    // 成绩单采用「课程 + 班级」为粒度，涉及多表写入，统一用事务
    waitForConnections: true,
    connectionLimit: 10,
    decimalNumbers: true // DECIMAL 直接返回 number，避免前端拿到 "88.5" 字符串
  },

  jwt: {
    secret: required('JWT_SECRET'),
    expiresIn: process.env.JWT_EXPIRES || '8h'
  },

  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173'
};
