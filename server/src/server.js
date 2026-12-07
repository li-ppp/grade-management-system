/* ============================================================
 * server.js —— 进程入口
 * 启动前先探一次数据库，连不上就把「怎么修」直接打印出来
 * ============================================================ */
import app from './app.js';
import { config } from './config.js';
import { checkConnection } from './db.js';

const { ok, error } = await checkConnection();

if (!ok) {
  console.error('\n[启动失败] 连不上 MySQL：', error.code || error.message);
  console.error('请逐项检查：');
  console.error('  1) MySQL 服务是否已启动（Windows 服务名通常是 MySQL80 / MySQL）');
  console.error('  2) server/.env 是否存在，DB_USER / DB_PASSWORD / DB_NAME 是否正确');
  console.error('  3) 数据库是否已初始化：npm run db:init');
  console.error('  4) 库名是否为 ' + config.db.database + '（首次需先建库，见 sql/01-schema.sql）\n');
  process.exit(1);
}

app.listen(config.port, () => {
  console.log(`\n  API 已启动  →  http://localhost:${config.port}/api/health`);
  console.log(`  数据库     →  ${config.db.user}@${config.db.host}:${config.db.port}/${config.db.database}`);
  console.log(`  允许跨域   →  ${config.corsOrigin}\n`);
});
