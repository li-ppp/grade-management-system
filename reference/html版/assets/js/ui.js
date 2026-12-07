/* ============================================================
 * ui.js —— 通用交互件：Toast / 弹窗 / 转义 / 格式化
 * 替代 alert()，避免原生弹框打断流程
 * ============================================================ */

const UI = {
  esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  },

  /* ---- Toast ---- */
  toast(msg, type) {
    let box = document.getElementById('uiToast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'uiToast';
      box.className = 'ui-toast-box';
      document.body.appendChild(box);
    }
    const t = document.createElement('div');
    t.className = 'ui-toast ' + (type || 'ok');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => { t.classList.add('out'); }, 2400);
    setTimeout(() => { t.remove(); }, 2800);
  },

  /* ---- 弹窗 ----
   * opts = {title, desc, body(HTML/节点), confirmText, cancelText,
   *         tone:'ok'|'warn'|'err', onConfirm, hideCancel, width}
   */
  modal(opts) {
    this.closeModal();
    const tone = opts.tone || 'ok';
    const wrap = document.createElement('div');
    wrap.className = 'ui-mask';
    wrap.id = 'uiMask';
    wrap.innerHTML =
      '<div class="ui-modal tone-' + tone + '" style="width:' + (opts.width || 560) + 'px">' +
        '<div class="ui-modal-hd">' +
          '<h3>' + this.esc(opts.title || '') + '</h3>' +
          (opts.desc ? '<p>' + opts.desc + '</p>' : '') +
        '</div>' +
        '<div class="ui-modal-bd">' + (opts.body || '') + '</div>' +
        '<div class="ui-modal-ft">' +
          (opts.hideCancel ? '' : '<button class="btn ghost" data-act="cancel">' +
            this.esc(opts.cancelText || '取消') + '</button>') +
          '<button class="btn ' + (tone === 'err' ? 'danger' : 'primary') +
            '" data-act="ok">' + this.esc(opts.confirmText || '确定') + '</button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(wrap);

    const close = () => this.closeModal();
    wrap.addEventListener('click', ev => {
      if (ev.target === wrap) return close();
      const act = ev.target.getAttribute && ev.target.getAttribute('data-act');
      if (act === 'cancel') return close();
      if (act === 'ok') {
        if (typeof opts.onConfirm === 'function') {
          // onConfirm 返回 false 表示不关闭（校验没过）
          if (opts.onConfirm(wrap) === false) return;
        }
        close();
      }
    });
    const first = wrap.querySelector('input,select,textarea');
    if (first) setTimeout(() => first.focus(), 40);
    return wrap;
  },

  closeModal() {
    const m = document.getElementById('uiMask');
    if (m) m.remove();
  },

  /* 只提示、不提供"确定"以外的选择 */
  alertBox(title, desc, body) {
    this.modal({ title, desc, body, hideCancel: true, confirmText: '知道了' });
  },

  fmtScore(v) {
    if (v === null || v === undefined || v === '') return '—';
    return String(v);
  },

  pass(score) {
    // 0 分是有效成绩，低于 60 不及格
    return score !== null && score >= 60;
  }
};

window.UI = UI;
