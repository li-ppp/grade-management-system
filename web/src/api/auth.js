import { http } from './http.js';

/** 登录 / 会话 / 退出 / 修改密码（对应 S01a、S01b、S02、S24） */
export const authApi = {
  login: (username, password) => http.post('/auth/login', { username, password }),
  me: () => http.get('/auth/me'),
  logout: () => http.post('/auth/logout'),
  changePassword: (oldPassword, newPassword) => http.put('/auth/password', { oldPassword, newPassword })
};
