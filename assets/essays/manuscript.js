/* 手稿原页：篇目→页码映射 + 全屏看图灯箱（阅读页、校对台共用） */
(function (global) {
  'use strict';

  var CFG = {
    chuzhong: {
      name: '初中随笔',
      dir: 'assets/essays/pages/cz',
      total: 73,
      ranges: {
        1: [1, 3], 2: [4, 5], 3: [6, 9], 4: [10, 12], 5: [13, 14],
        6: [15, 17], 7: [18, 19], 8: [20, 21], 9: [22, 24], 10: [24, 26],
        11: [27, 28], 12: [29, 31], 13: [32, 33], 14: [34, 35], 15: [36, 36],
        16: [37, 41], 17: [42, 44], 18: [45, 47], 19: [48, 50], 20: [51, 52],
        21: [53, 54], 22: [55, 56], 23: [57, 59], 24: [60, 61], 25: [62, 63],
        26: [64, 65], 27: [66, 67], 28: [68, 69], 29: [70, 71], 30: [72, 73]
      }
    },
    chusan: {
      name: '初三下随笔',
      dir: 'assets/essays/pages/c3',
      total: 6,
      ranges: { 1: [1, 1], 2: [2, 2], 3: [3, 3], 4: [4, 5], 5: [6, 6] }
    }
  };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function cfg(coll) { return CFG[coll] || CFG.chuzhong; }
  function range(coll, n) {
    var r = cfg(coll).ranges[n];
    return r ? [r[0], r[1]] : [1, 1];
  }
  function rangeText(r) {
    return r[0] === r[1] ? '第 ' + r[0] + ' 页' : '第 ' + r[0] + '–' + r[1] + ' 页';
  }
  function url(coll, p) { return cfg(coll).dir + '/' + pad(p) + '.jpg'; }
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  var CSS = [
    '.ms-lb{position:fixed;inset:0;z-index:300;display:none;flex-direction:column;background:rgba(10,12,16,.95);}',
    '.ms-lb.open{display:flex;}',
    '.ms-lb-bar{display:flex;align-items:center;gap:.35rem;flex-wrap:wrap;padding:.45rem .8rem;',
    '  background:rgba(0,0,0,.42);border-bottom:1px solid rgba(255,255,255,.12);color:#eef0f4;',
    '  font-size:.82rem;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;}',
    '.ms-lb-title{font-weight:600;white-space:nowrap;margin-right:.3rem;}',
    '.ms-lb-spacer{flex:1;}',
    '.ms-lb-bar button{font-family:inherit;font-size:.82rem;line-height:1.35;color:#eef0f4;background:rgba(255,255,255,.1);',
    '  border:1px solid rgba(255,255,255,.16);border-radius:8px;padding:.28rem .6rem;cursor:pointer;white-space:nowrap;}',
    '.ms-lb-bar button:hover{background:rgba(255,255,255,.22);}',
    '.ms-lb-bar button:disabled{opacity:.35;cursor:default;}',
    '.ms-lb-ind{min-width:4.8rem;text-align:center;font-variant-numeric:tabular-nums;}',
    '.ms-lb-pct{min-width:3.2rem;text-align:center;font-variant-numeric:tabular-nums;color:#cbd5e1;}',
    '.ms-lb-view{flex:1;overflow:auto;position:relative;cursor:grab;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;}',
    '.ms-lb-view.drag{cursor:grabbing;}',
    '.ms-lb-view img{display:block;width:100%;max-width:none;height:auto;background:#fff;user-select:none;-webkit-user-drag:none;}',
    '.ms-lb-msg{position:absolute;left:50%;top:1.1rem;transform:translateX(-50%);color:#e5e7eb;font-size:.82rem;',
    '  background:rgba(0,0,0,.62);padding:.3rem .8rem;border-radius:999px;white-space:nowrap;}',
    '@media (max-width:640px){.ms-lb-title{display:none;}.ms-lb-bar{padding:.4rem .5rem;gap:.3rem;}}'
  ].join('\n');

  function injectCSS() {
    if (document.getElementById('ms-lb-style')) return;
    var st = document.createElement('style');
    st.id = 'ms-lb-style';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  var lb = null;
  var cache = {};
  var S = { coll: null, page: 1, zoom: 1, opts: {}, drag: null };

  function preload(coll, p) {
    var c = cfg(coll);
    if (p < 1 || p > c.total) return;
    var k = coll + ':' + p;
    if (cache[k]) return;
    var im = new Image();
    im.src = url(coll, p);
    cache[k] = im;
  }

  function setZoom(z, cx, cy) {
    if (!lb) return;
    var view = lb._view, img = lb._img;
    z = clamp(z, 1, 6);
    var ow = img.clientWidth || view.clientWidth || 1;
    var oh = img.clientHeight || 1;
    var rect = view.getBoundingClientRect();
    var px = (cx == null ? rect.left + view.clientWidth / 2 : cx) - rect.left;
    var py = (cy == null ? rect.top + view.clientHeight / 2 : cy) - rect.top;
    var rx = (view.scrollLeft + px) / ow;
    var ry = (view.scrollTop + py) / oh;
    S.zoom = z;
    img.style.width = Math.round(z * 100) + '%';
    var nw = img.clientWidth, nh = img.clientHeight;
    view.scrollLeft = rx * nw - px;
    view.scrollTop = ry * nh - py;
    lb._pct.textContent = Math.round(z * 100) + '%';
  }

  function go(d) {
    var c = cfg(S.coll);
    var p = clamp(S.page + d, 1, c.total);
    if (p === S.page) return;
    S.page = p;
    loadPage();
  }

  function loadPage() {
    var c = cfg(S.coll);
    lb._title.textContent = c.name + ' · 手稿原页';
    lb._ind.textContent = '第 ' + S.page + ' / ' + c.total + ' 页';
    lb._prev.disabled = S.page <= 1;
    lb._next.disabled = S.page >= c.total;
    lb._msg.style.display = '';
    lb._msg.textContent = '原稿载入中…';
    lb._img.style.width = Math.round(S.zoom * 100) + '%';
    lb._pct.textContent = Math.round(S.zoom * 100) + '%';
    lb._view.scrollTop = 0;
    lb._view.scrollLeft = 0;
    lb._img.src = url(S.coll, S.page);
    if (lb._img.complete && lb._img.naturalWidth) lb._msg.style.display = 'none';
    preload(S.coll, S.page + 1);
    preload(S.coll, S.page - 1);
    if (S.opts.onChange) { try { S.opts.onChange(S.page); } catch (e) {} }
  }

  function onKey(ev) {
    if (!lb || !lb.classList.contains('open')) return;
    var k = ev.key;
    if (k === 'Escape') { ev.preventDefault(); ev.stopPropagation(); close(); }
    else if (k === 'ArrowLeft') { ev.preventDefault(); ev.stopPropagation(); go(-1); }
    else if (k === 'ArrowRight') { ev.preventDefault(); ev.stopPropagation(); go(1); }
    else if (k === '+' || k === '=') { ev.preventDefault(); ev.stopPropagation(); setZoom(S.zoom * 1.2); }
    else if (k === '-' || k === '_') { ev.preventDefault(); ev.stopPropagation(); setZoom(S.zoom / 1.2); }
    else if (k === '0') { ev.preventDefault(); ev.stopPropagation(); setZoom(1); }
  }

  function build() {
    injectCSS();
    var el = document.createElement('div');
    el.className = 'ms-lb';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '手稿原页');
    el.innerHTML =
      '<div class="ms-lb-bar">' +
        '<span class="ms-lb-title"></span>' +
        '<button type="button" data-act="prev">‹ 上一页</button>' +
        '<span class="ms-lb-ind"></span>' +
        '<button type="button" data-act="next">下一页 ›</button>' +
        '<span class="ms-lb-spacer"></span>' +
        '<button type="button" data-act="zout" title="缩小（-）">−</button>' +
        '<span class="ms-lb-pct"></span>' +
        '<button type="button" data-act="zin" title="放大（+）">＋</button>' +
        '<button type="button" data-act="fit" title="适应宽度（0）">适应</button>' +
        '<button type="button" data-act="close" title="关闭（Esc）">关闭 ✕</button>' +
      '</div>' +
      '<div class="ms-lb-view" tabindex="-1"><img alt="手稿原页" draggable="false"><div class="ms-lb-msg">原稿载入中…</div></div>';
    document.body.appendChild(el);

    lb = el;
    lb._bar = el.querySelector('.ms-lb-bar');
    lb._title = el.querySelector('.ms-lb-title');
    lb._ind = el.querySelector('.ms-lb-ind');
    lb._pct = el.querySelector('.ms-lb-pct');
    lb._prev = el.querySelector('[data-act="prev"]');
    lb._next = el.querySelector('[data-act="next"]');
    lb._view = el.querySelector('.ms-lb-view');
    lb._img = el.querySelector('.ms-lb-view img');
    lb._msg = el.querySelector('.ms-lb-msg');

    lb._bar.addEventListener('click', function (ev) {
      var b = ev.target.closest('button[data-act]');
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'prev') go(-1);
      else if (act === 'next') go(1);
      else if (act === 'zin') setZoom(S.zoom * 1.25);
      else if (act === 'zout') setZoom(S.zoom / 1.25);
      else if (act === 'fit') setZoom(1);
      else if (act === 'close') close();
    });

    var view = lb._view;
    lb._img.addEventListener('load', function () { lb._msg.style.display = 'none'; });
    lb._img.addEventListener('error', function () {
      lb._msg.textContent = '原稿载入失败，请检查网络后重试';
      lb._msg.style.display = '';
    });

    view.addEventListener('wheel', function (ev) {
      if (ev.ctrlKey || ev.metaKey) {
        ev.preventDefault();
        setZoom(S.zoom * (ev.deltaY < 0 ? 1.12 : 1 / 1.12), ev.clientX, ev.clientY);
      }
    }, { passive: false });

    view.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      S.drag = { x: ev.clientX, y: ev.clientY, l: view.scrollLeft, t: view.scrollTop, moved: false, id: ev.pointerId };
      try { view.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    view.addEventListener('pointermove', function (ev) {
      if (!S.drag || ev.pointerId !== S.drag.id) return;
      var dx = ev.clientX - S.drag.x, dy = ev.clientY - S.drag.y;
      if (!S.drag.moved && Math.abs(dx) + Math.abs(dy) > 5) {
        S.drag.moved = true;
        view.classList.add('drag');
      }
      if (S.drag.moved) {
        view.scrollLeft = S.drag.l - dx;
        view.scrollTop = S.drag.t - dy;
        ev.preventDefault();
      }
    });
    function endDrag(ev) {
      if (!S.drag || (ev && ev.pointerId !== S.drag.id)) return;
      view.classList.remove('drag');
      S.drag = null;
    }
    view.addEventListener('pointerup', endDrag);
    view.addEventListener('pointercancel', endDrag);
    view.addEventListener('dblclick', function (ev) {
      if (S.zoom > 1.5) setZoom(1);
      else setZoom(2.4, ev.clientX, ev.clientY);
    });
    el.addEventListener('click', function (ev) {
      if (ev.target === el) close();
    });
    window.addEventListener('keydown', onKey, true);
  }

  var prevOverflow = null;

  function open(coll, page, opts) {
    if (!lb) build();
    S.coll = CFG[coll] ? coll : 'chuzhong';
    S.page = clamp(page || 1, 1, cfg(S.coll).total);
    S.zoom = 1;
    S.opts = opts || {};
    S.drag = null;
    lb.classList.add('open');
    prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    loadPage();
    try { lb._view.focus({ preventScroll: true }); } catch (e) {}
  }

  function close() {
    if (!lb || !lb.classList.contains('open')) return;
    lb.classList.remove('open');
    document.documentElement.style.overflow = prevOverflow == null ? '' : prevOverflow;
    var cb = S.opts.onClose;
    S.opts = {};
    if (cb) { try { cb(); } catch (e) {} }
  }

  global.MS = {
    CFG: CFG,
    cfg: cfg,
    range: range,
    rangeText: rangeText,
    url: url,
    open: open,
    close: close,
    isOpen: function () { return !!(lb && lb.classList.contains('open')); }
  };
})(window);
