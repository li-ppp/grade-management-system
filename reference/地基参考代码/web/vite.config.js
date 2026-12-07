import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    open: true,
    // 开发期把 /api 转发到后端，前端代码里只写 '/api/xxx'
    // 好处：不用配 baseURL，也不会遇到跨域与 cookie 问题
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true
      }
    }
  }
});
