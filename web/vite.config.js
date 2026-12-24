import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    open: true,
    // 监听 0.0.0.0：手机/其它设备可用「本机 IPv4 + 5173」访问（热点联调）
    host: true,
    // 开发期把 /api 转发到后端，前端代码里只写 '/api/xxx'
    // 好处：不用配 baseURL，也不会遇到跨域与 cookie 问题
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        // 手机/热点联调：浏览器 Origin 是 http://<本机IP>:5173，而 Spring 只放行
        // CORS_ORIGIN=http://localhost:5173，原样转发会被拒（403 Invalid CORS request）。
        // 在代理层把 Origin 统一改写为允许值，后端无需感知访问来源设备。
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            if (proxyReq.getHeader('origin')) proxyReq.setHeader('origin', 'http://localhost:5173');
          });
        }
      }
    }
  }
});
