import { http } from './http.js';

/** 登录 / 会话 / 退出（对应 S01a、S01b、S02） */
export const authApi = {
  login: (username, password) => http.post('/auth/login', { username, password }),
  me: () => http.get('/auth/me'),
  logout: () => http.post('/auth/logout')
};
