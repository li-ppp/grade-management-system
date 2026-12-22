<script setup>
/* ============================================================
 * DistributionChart —— 成绩分布 Canvas 柱状图
 * 纯 Canvas 手绘（项目不引图表库），视觉走 tokens 变量：
 * 暖陶土色柱体、纸面质感浅轨道、无网格线只留基线
 * props.bands: [{ label, count, color }]（color 可为 var 名或裸值）
 * props.total: 参与百分比计算的总人数（未录入也计入）
 * 交互：hover 高亮 + 气泡提示；动效固定 200ms（视觉规范上限）
 * ============================================================ */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps({
  bands: { type: Array, required: true },
  total: { type: Number, default: 0 }
});

const wrapRef = ref(null);
const canvasRef = ref(null);

/* 颜色统一在绘制时解析：var 名走 getComputedStyle，裸值原样用 */
function resolveColor(c) {
  if (c.startsWith('var(')) {
    const name = c.slice(4, -1).trim();
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#D9CCC3';
  }
  return c;
}

const css = () => getComputedStyle(document.documentElement);

let ctx = null;
let barRects = [];        // 每次绘制的柱体命中区，供 hover 用
let hovered = -1;
let rafId = 0;
let resizeObs = null;

/* 柱体生长动效：200ms ease-out，跟随系统「减少动效」时直接画满 */
function animateDraw() {
  cancelAnimationFrame(rafId);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    draw(1);
    return;
  }
  const start = performance.now();
  const DURATION = 200;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / DURATION);
    draw(1 - Math.pow(1 - t, 3));
    if (t < 1) rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}

function roundTopPath(c, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h);
  c.beginPath();
  c.moveTo(x, y + h);
  c.lineTo(x, y + rr);
  c.arcTo(x, y, x + rr, y, rr);
  c.arcTo(x + w, y, x + w, y + rr, rr);
  c.lineTo(x + w, y + h);
  c.closePath();
}

function draw(progress) {
  if (!ctx) return;
  const cv = canvasRef.value;
  const dpr = window.devicePixelRatio || 1;
  const w = wrapRef.value.clientWidth;
  const h = 264;
  cv.width = w * dpr;
  cv.height = h * dpr;
  cv.style.width = w + 'px';
  cv.style.height = h + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const t = css();
  const padX = 26;
  const padTop = 52;    // 顶部留柱顶数值
  const padBottom = 46; // 底部留段名与百分比
  const plotH = h - padTop - padBottom;
  const slot = (w - padX * 2) / props.bands.length;
  const barW = Math.min(64, slot * 0.46);

  barRects = [];
  props.bands.forEach((b, i) => {
    const cx = padX + slot * i + slot / 2;
    const x = cx - barW / 2;
    const ratio = props.total > 0 ? b.count / props.total : 0;
    const barH = plotH * ratio * progress;

    /* 浅色轨道：纸面质感，同一宽度通高 */
    ctx.fillStyle = resolveColor('#F3E7DC');
    roundTopPath(ctx, x, padTop, barW, plotH, 9);
    ctx.fill();

    /* 柱体 */
    if (barH > 0.5) {
      ctx.fillStyle = resolveColor(b.color);
      roundTopPath(ctx, x, padTop + plotH - barH, barW, barH, 9);
      ctx.fill();
      if (i === hovered) {
        /* hover 高亮：叠一层白，让柱体变浅 */
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        roundTopPath(ctx, x, padTop + plotH - barH, barW, barH, 9);
        ctx.fill();
      }
    }

    /* 柱顶数值：等宽字体，未录入段用灰 */
    ctx.font = '600 13px ' + t.getPropertyValue('--font-num').trim();
    ctx.fillStyle = b.label === '未录入' ? t.getPropertyValue('--c-ink-3').trim() : t.getPropertyValue('--c-ink').trim();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const valueY = Math.max(padTop + plotH - barH - 8, padTop + 8);
    if (b.count > 0 || ratio === 0) ctx.fillText(String(b.count), cx, valueY);

    /* 底部段名 + 百分比 */
    ctx.font = '400 12px ' + t.getPropertyValue('--font').trim();
    ctx.fillStyle = t.getPropertyValue('--c-ink-2').trim();
    ctx.fillText(b.label, cx, padTop + plotH + 18);
    ctx.font = '400 11px ' + t.getPropertyValue('--font-num').trim();
    ctx.fillStyle = t.getPropertyValue('--c-ink-3').trim();
    ctx.fillText(Math.round(ratio * 100) + '%', cx, padTop + plotH + 34);

    barRects.push({ x: padX + slot * i, w: slot, cx, barW });
  });

  /* 基线：唯一一条线，不加网格 */
  ctx.strokeStyle = t.getPropertyValue('--c-line-strong').trim();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, padTop + plotH + 0.5);
  ctx.lineTo(w - padX, padTop + plotH + 0.5);
  ctx.stroke();

  /* hover 气泡：count + 占比 */
  if (hovered >= 0 && props.bands[hovered]) {
    const b = props.bands[hovered];
    const pct = props.total > 0 ? Math.round((b.count / props.total) * 100) : 0;
    const text = b.count + ' 人 · ' + pct + '%';
    ctx.font = '400 12px ' + t.getPropertyValue('--font').trim();
    const tw = ctx.measureText(text).width + 20;
    const bx = Math.min(Math.max(barRects[hovered].cx - tw / 2, 6), w - tw - 6);
    const by = padTop + plotH * (props.total > 0 ? b.count / props.total : 0) - 34;
    const ty = Math.max(by, 6);
    ctx.fillStyle = t.getPropertyValue('--c-ink').trim();
    roundTopPath(ctx, bx, ty, tw, 24, 8);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + tw / 2, ty + 12);
  }
}

function onMove(e) {
  const rect = canvasRef.value.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;
  const plotH = 264 - 52 - 46;
  let idx = barRects.findIndex((r) => mx >= r.x && mx < r.x + r.w && my >= 52 && my <= 52 + plotH);
  if (idx !== hovered) {
    hovered = idx;
    canvasRef.value.style.cursor = idx >= 0 ? 'pointer' : 'default';
    draw(1);
  }
}

function onLeave() {
  if (hovered !== -1) {
    hovered = -1;
    canvasRef.value.style.cursor = 'default';
    draw(1);
  }
}

onMounted(() => {
  ctx = canvasRef.value.getContext('2d');
  animateDraw();
  resizeObs = new ResizeObserver(() => draw(1));
  resizeObs.observe(wrapRef.value);
});
onBeforeUnmount(() => {
  cancelAnimationFrame(rafId);
  resizeObs?.disconnect();
});

/* 父组件每次传的都是新数组，引用比较必触发，无需 deep 遍历 */
watch(() => [props.bands, props.total], animateDraw);
</script>

<template>
  <div ref="wrapRef" class="dist-wrap">
    <canvas
      ref="canvasRef"
      role="img"
      aria-label="成绩分布柱状图：80至100、60至79、0至59 与未录入四段人数"
      @mousemove="onMove"
      @mouseleave="onLeave"
    ></canvas>
  </div>
</template>

<style scoped>
.dist-wrap { margin-top: 14px; width: 100%; }
canvas { display: block; }
</style>
