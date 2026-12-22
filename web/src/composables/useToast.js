/* ============================================================
 * useToast —— 右上角轻提示的通用逻辑
 * 此前 ScoresView / CourseDetailView / ClassesView 各自复制同一段
 * ref + timer 管理（4200ms 自动消失），收敛于此。
 * 组件卸载时清掉挂起定时器，避免闭包写已卸载组件的状态。
 * ============================================================ */
import { onBeforeUnmount, ref } from 'vue';

export function useToast(duration = 4200) {
  const toast = ref('');
  let timer = null;

  function showToast(msg) {
    toast.value = msg;
    clearTimeout(timer);
    timer = setTimeout(() => (toast.value = ''), duration);
  }

  onBeforeUnmount(() => clearTimeout(timer));
  return { toast, showToast };
}
