/* 随笔站点共用脚本：Markdown 渲染、篇目解析、本地校对稿存储
 * 不依赖任何第三方库，直接静态托管在 GitHub Pages 上即可运行。
 */
(function (global) {
  'use strict';

  var TK_SRC = '〔待核(?:：([^〕]*))?〕';
  var TK_RE = new RegExp(TK_SRC, 'g');
  var STORE_KEY = 'essays_workbench_v1';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function escAttr(s) {
    return esc(s).replace(/"/g, '&quot;').replace(/\r?\n/g, ' ');
  }
  function plain(s) {
    return String(s)
      .replace(/<span\b[^>]*>|<\/span>/gi, '')
      .replace(new RegExp(TK_SRC, 'g'), '')
      .replace(/\*\*/g, '')
      .replace(/[`*]/g, '')
      .trim();
  }
  function countTK(s) {
    var m = String(s).match(/〔待核/g);
    return m ? m.length : 0;
  }

  /* ---------- 行内渲染 ---------- */
  function inline(text, ctx) {
    var s = String(text);
    /* 行内代码先整体保护，里面的标记与星号按字面显示 */
    var codes = [];
    s = s.replace(/`([^`]+)`/g, function (m, c) {
      codes.push(c);
      return '\u0003' + (codes.length - 1) + '\u0003';
    });
    var tokens = [];
    s = s.replace(TK_RE, function (m, note) {
      tokens.push({ note: note || '', raw: m });
      return '\u0001' + (tokens.length - 1) + '\u0001';
    });
    var spans = [];
    s = s.replace(/<span\b[^>]*>|<\/span>|<br\s*\/?>/gi, function (m) {
      spans.push(m);
      return '\u0002' + (spans.length - 1) + '\u0002';
    });
    s = esc(s);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/\u0002(\d+)\u0002/g, function (m, i) { return spans[+i]; });
    s = s.replace(/\u0003(\d+)\u0003/g, function (m, i) { return '<code>' + esc(codes[+i]) + '</code>'; });
    s = s.replace(/\u0001(\d+)\u0001/g, function (m, i) {
      var t = tokens[+i];
      return ctx && ctx.marker ? ctx.marker(t.note, t.raw) : t.raw;
    });
    return s;
  }

  /* ---------- 块级解析 ---------- */
  function parseBlocks(md) {
    var lines = String(md).replace(/\r\n/g, '\n').split('\n');
    var out = [];
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (!line.trim()) { i++; continue; }
      if (/^\s*---+\s*$/.test(line)) { out.push({ t: 'hr' }); i++; continue; }
      var m = line.match(/^(#{1,4})\s+(.*)$/);
      if (m) { out.push({ t: 'h' + m[1].length, text: m[2] }); i++; continue; }
      if (/^>\s?/.test(line)) {
        var buf = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          buf.push(lines[i].replace(/^>\s?/, ''));
          i++;
        }
        out.push({ t: 'quote', lines: buf });
        continue;
      }
      if (/^\s*[-*]\s+/.test(line)) {
        var items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
          i++;
        }
        out.push({ t: 'ul', items: items });
        continue;
      }
      if (/^\s*\d+\.\s+/.test(line)) {
        var oitems = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          oitems.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
          i++;
        }
        out.push({ t: 'ol', items: oitems });
        continue;
      }
      var pbuf = [line.trim()];
      i++;
      while (i < lines.length && lines[i].trim() &&
             !/^(#{1,4}\s|>\s?|\s*---+\s*$|\s*[-*]\s+|\s*\d+\.\s+)/.test(lines[i])) {
        pbuf.push(lines[i].trim());
        i++;
      }
      out.push({ t: 'p', text: pbuf.join('') });
    }
    return out;
  }

  function renderBlocks(md, ctx) {
    var bs = parseBlocks(md);
    var out = [];
    for (var k = 0; k < bs.length; k++) {
      var b = bs[k];
      if (b.t === 'h1' || b.t === 'h2' || b.t === 'h3' || b.t === 'h4') {
        out.push('<' + b.t + '>' + inline(b.text, ctx) + '</' + b.t + '>');
      } else if (b.t === 'hr') {
        out.push('<hr>');
      } else if (b.t === 'p') {
        out.push('<p>' + inline(b.text, ctx) + '</p>');
      } else if (b.t === 'ul' || b.t === 'ol') {
        out.push('<' + b.t + '>' + b.items.map(function (x) {
          return '<li>' + inline(x, ctx) + '</li>';
        }).join('') + '</' + b.t + '>');
      } else if (b.t === 'quote') {
        var html = '';
        var lis = [];
        var flush = function () {
          if (lis.length) {
            html += '<ul>' + lis.map(function (x) {
              return '<li>' + inline(x, ctx) + '</li>';
            }).join('') + '</ul>';
            lis = [];
          }
        };
        for (var j = 0; j < b.lines.length; j++) {
          var l = b.lines[j];
          if (/^\s*[-*]\s+/.test(l)) {
            lis.push(l.replace(/^\s*[-*]\s+/, ''));
          } else {
            flush();
            if (l.trim()) html += '<p>' + inline(l, ctx) + '</p>';
          }
        }
        flush();
        out.push('<blockquote>' + html + '</blockquote>');
      }
    }
    return out.join('\n');
  }

  /* ---------- 合集解析（保留每篇在原文中的偏移，便于回写） ---------- */
  function parseCollection(md) {
    md = String(md).replace(/\r\n/g, '\n');
    var idx = [];
    var re = /^## /gm;
    var m;
    while ((m = re.exec(md))) idx.push(m.index);
    var first = idx.length ? idx[0] : md.length;
    var header = md.slice(0, first);
    var essays = [];
    var footer = null;
    for (var k = 0; k < idx.length; k++) {
      var start = idx[k];
      var end = k + 1 < idx.length ? idx[k + 1] : md.length;
      var src = md.slice(start, end);
      var head = src.split('\n')[0];
      var mm = head.match(/^##\s+(\d+)\.\s*(.*)$/);
      if (mm) {
        var core = src.replace(/\s+$/, '');
        var tail = src.slice(core.length);
        var hr = core.match(/\n+---$/);
        if (hr) {
          tail = core.slice(hr.index) + tail;
          core = core.slice(0, hr.index);
        }
        var rawTitle = mm[2];
        /* 分数标签可能出现在篇题之后，也可能后面还跟着针对分数的〔待核〕；
           分数内容不限纯数字（改写后可能出现 80? / 80[?] 等写法） */
        var sm = rawTitle.match(/<span\b[^>]*>([^<]*)<\/span>/);
        var score = null, scoreTk = '', scoreTkNote = '';
        var titleSrc = rawTitle;
        var pos = null;
        if (sm && sm[1].trim()) {
          var inner = sm[1], scoreTxt = inner.trim();
          score = scoreTxt;
          var tBase = 5 + String(mm[1]).length; /* '## 16. ' 中题名在 core 里的起点 */
          var sSpanStart = tBase + sm.index;
          var sSpanEnd = sSpanStart + sm[0].length;
          var dStart = sSpanStart + sm[0].indexOf('>') + 1 + (inner.length - inner.replace(/^\s+/, '').length);
          var pre = rawTitle.slice(0, sm.index).replace(/\s+$/, '');
          var post = rawTitle.slice(sm.index + sm[0].length);
          var pm = post.match(/^(\s*)(〔待核(?:：[^〕]*)?〕)\s*$/);
          if (pm) {
            scoreTk = pm[2];
            var nm = scoreTk.match(/^〔待核(?:：([^〕]*))?〕$/);
            scoreTkNote = (nm && nm[1]) || '';
            pos = {
              spanStart: sSpanStart,
              spanEnd: sSpanEnd,
              sStart: dStart,
              sEnd: dStart + score.length,
              tkStart: sSpanEnd + pm[1].length,
              tkEnd: sSpanEnd + pm[1].length + scoreTk.length
            };
            post = '';
          }
          titleSrc = (pre + post).trim();
        }
        essays.push({
          n: +mm[1],
          rawTitle: rawTitle,
          titleSrc: titleSrc,
          title: plain(titleSrc),
          score: score,
          scoreTk: scoreTk,
          scoreTkNote: scoreTkNote,
          scorePos: pos,
          start: start,
          end: end,
          src: src,
          core: core,
          tail: tail,
          tk: countTK(core)
        });
      } else {
        footer = { start: start, end: end, src: src };
      }
    }
    return { md: md, header: header, essays: essays, footer: footer };
  }

  function markerOffsets(src) {
    var re = new RegExp(TK_SRC, 'g');
    var arr = [];
    var m;
    while ((m = re.exec(src))) {
      arr.push({ start: m.index, end: m.index + m[0].length, note: m[1] || '', raw: m[0] });
    }
    return arr;
  }

  /* ---------- 本地存储 ---------- */
  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36) + ':' + s.length;
  }
  function loadSaved() {
    try { return JSON.parse(global.localStorage.getItem(STORE_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }
  function saveSaved(o) {
    try { global.localStorage.setItem(STORE_KEY, JSON.stringify(o)); return true; }
    catch (e) { return false; }
  }
  function clearSaved(key) {
    var s = loadSaved();
    if (key) delete s[key]; else s = {};
    saveSaved(s);
  }

  /* ---------- 终稿导出 ---------- */
  function finalText(md, opts) {
    opts = opts || {};
    var stripMeta = opts.stripMeta !== false;
    var stripTk = !!opts.stripTk;
    var cleanTk = function (s) { return s.replace(new RegExp(TK_SRC, 'g'), ''); };
    var pc = parseCollection(md);
    if (stripMeta) {
      var h1m = pc.header.match(/^#\s+(.+)$/m);
      var title = (h1m ? h1m[1] : '').replace(/（修订版）|\(修订版\)/g, '').trim();
      var parts = ['# ' + title];
      pc.essays.forEach(function (e) {
        parts.push(stripTk ? cleanTk(e.core) : e.core);
      });
      return parts.join('\n\n') + '\n';
    }
    if (!stripTk) return md;
    var out = md;
    for (var k = pc.essays.length - 1; k >= 0; k--) {
      var e = pc.essays[k];
      out = out.slice(0, e.start) + cleanTk(e.core) + e.tail + out.slice(e.end);
    }
    return out;
  }

  /* ---------- 阅读模式的待核标记 ---------- */
  function readMarker(note) {
    var n = note ? '<span class="tk-note">' + esc(note) + '</span>' : '<span class="tk-note">原稿字迹难辨，待对照扫描件核验</span>';
    return '<span class="tk" role="button" tabindex="0">待核' + n + '</span>';
  }

  global.ES = {
    esc: esc,
    escAttr: escAttr,
    plain: plain,
    countTK: countTK,
    inline: inline,
    parseBlocks: parseBlocks,
    renderBlocks: renderBlocks,
    parseCollection: parseCollection,
    markerOffsets: markerOffsets,
    hash: hash,
    loadSaved: loadSaved,
    saveSaved: saveSaved,
    clearSaved: clearSaved,
    finalText: finalText,
    readMarker: readMarker
  };
})(window);
