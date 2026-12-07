/* ============================================================
 * app.js —— Express 应用装配
 * 新增模块时，只在这里多挂一行 app.use('/api/xxx', xxxRoutes)
 * ============================================================ */
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import authRoutes from './routes/auth.js';
import { errorMiddleware, notFoundMiddleware, sendOk } from './utils/respond.js';

const app = express();

app.use(cors({ origin: config.corsOrigin, credentials: false }));
app.use(express.json({ limit: '1mb' }));

/* 健康检查：前端启动时可用它确认后端活着 */
app.get('/api/health', (_req, res) => {
  sendOk(res, { time: new Date().toISOString() }, '服务正常');
});

/* ---- 已实现的模块 ---- */
app.use('/api/auth', authRoutes);

/* ---- 待实现模块（按 docs/tasks 的任务书逐个追加） ----
 * app.use('/api/classes',  classRoutes);    // M2  S03—S06
 * app.use('/api/students', studentRoutes);  // M2  S03、S07—S09
 * app.use('/api/courses',  courseRoutes);   // M1/S10—S12、M3/S13—S15、M4/S16—S20
 * app.use('/api/stats',    statsRoutes);    // M1  S22
 * app.use('/api/me',       meRoutes);       // M5  S21
 * ------------------------------------------------------ */

app.use(notFoundMiddleware);
app.use(errorMiddleware);

export default app;
