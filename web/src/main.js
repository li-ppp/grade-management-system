import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router/index.js';

import './styles/tokens.css';
import './styles/base.css';

const app = createApp(App);

// 顺序不能反：路由守卫里要用 pinia 的 store
app.use(createPinia());
app.use(router);
app.mount('#app');
