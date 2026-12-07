/* ============================================================
 * db.js —— MySQL 连接池 + 事务助手
 * 全项目唯一建连处；路由不许自己 new 连接
 * ============================================================ */
import mysql from 'mysql2/promise';
import { config } from './config.js';

export const pool = mysql.createPool(config.db);

/** 普通查询：返回 rows 数组（SELECT）或 ResultSetHeader（写操作） */
export async function query(sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return rows;
}

/**
 * 事务助手。凡是要么全成、要么全不成的写操作都必须走这里：
 * - 新建学生（档案 + 账号，INV-06）
 * - 删除学生（档案 + 账号）
 * - 批量加入课程成员（整批）
 * - 保存成绩单 / 最终确认（行 + 版本号）
 *
 * 用法：
 *   const result = await withTx(async (conn) => { ...; return x; });
 */
export async function withTx(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** 启动自检：连不上库时给出可操作的提示，而不是一堆堆栈 */
export async function checkConnection() {
  try {
    await pool.query('SELECT 1');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}
