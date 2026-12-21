/* 민가이버의 피클 실전 팁 노트 — 화면 동작 (ES5, WebView 호환)
   · 테마: 시스템 기본 + 수동 토글(3단계) + localStorage 기억
   · 목록: 실시간 검색 · 카테고리/태그 필터 · 글 수 표시 · NEW 표시
   · 글: 목차(TOC) · 읽기 진행률 · 맨 위로 · 이미지 확대 · 링크 복사
   · 조회수: 목록은 ?action=list 1회, 글은 6시간 중복 방지 후 ?action=hit
     (조회수 API 가 없거나 실패하면 아무것도 보여 주지 않고 조용히 넘어갑니다)
   alert/confirm/prompt 는 쓰지 않습니다.
*/
(function () {
  'use strict';

  var THEME_KEY = 'pickle-tips-theme';
  var MODE_LABEL = { auto: '시스템', light: '라이트', dark: '다크' };
  var MODE_ICON = { auto: '🖥', light: '☀️', dark: '🌙' };
  var MODE_ORDER = ['auto', 'light', 'dark'];

  var VIEWS_API = 'https://alsrkdlqj.mycafe24.com/apps/pickle-tips/views.php';
  var VIEWS_SEEN_KEY = 'pickle-tips-viewed:';
  var VIEWS_SEEN_TTL = 6 * 60 * 60 * 1000; // 6시간
  var VIEWS_TIMEOUT = 6000;
  var VIEWS_SLUG_RE = /^[a-z0-9][a-z0-9-]{1,120}$/;

  /* ── 작은 도우미 ───────────────────────── */
  function safe(fn) {
    try {
      return fn();
    } catch (e) {
      return undefined;
    }
  }

  function each(nodes, fn) {
    if (!nodes) return;
    for (var i = 0; i < nodes.length; i++) fn(nodes[i], i);
  }

  function idxOf(arr, v) {
    for (var i = 0; i < arr.length; i++) if (arr[i] === v) return i;
    return -1;
  }

  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function trim(s) {
    return String(s == null ? '' : s).replace(/^\s+|\s+$/g, '');
  }

  function storeGet(k) {
    try {
      return window.localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  }

  function storeSet(k, v) {
    try {
      window.localStorage.setItem(k, v);
    } catch (e) {}
  }

  function storeDel(k) {
    try {
      window.localStorage.removeItem(k);
    } catch (e) {}
  }

  /* ── 1. 테마 ───────────────────────────── */
  var Theme = (function () {
    var mq = null;

    try {
      mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    } catch (e) {
      mq = null;
    }

    function readMode() {
      var v = storeGet(THEME_KEY);
      return v === 'light' || v === 'dark' ? v : 'auto';
    }

    function systemDark() {
      return !!(mq && mq.matches);
    }

    function resolve(mode) {
      if (mode === 'light' || mode === 'dark') return mode;
      return systemDark() ? 'dark' : 'light';
    }

    function buttons() {
      return document.querySelectorAll('[data-theme-toggle]');
    }

    function paint(btn, mode) {
      var pos = idxOf(MODE_ORDER, mode);
      if (pos < 0) pos = 0;
      var next = MODE_ORDER[(pos + 1) % MODE_ORDER.length];
      var label = MODE_LABEL[mode] || MODE_LABEL.auto;

      var iconEl = btn.querySelector('.theme-toggle__icon');
      var labelEl = btn.querySelector('.theme-toggle__label');
      if (iconEl) iconEl.textContent = MODE_ICON[mode] || MODE_ICON.auto;
      if (labelEl) labelEl.textContent = label;
      if (!iconEl && !labelEl) btn.textContent = (MODE_ICON[mode] || '') + ' ' + label;

      btn.setAttribute('data-mode', mode);
      btn.setAttribute('title', '테마: ' + label);
      btn.setAttribute(
        'aria-label',
        '테마 ' + label + '. 누르면 ' + (MODE_LABEL[next] || '') + '(으)로 바뀝니다.'
      );
    }

    function apply(mode) {
      var eff = resolve(mode);
      var root = document.documentElement;
      root.setAttribute('data-theme', eff);
      root.setAttribute('data-theme-mode', mode);

      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', eff === 'dark' ? '#101310' : '#fbf9f4');

      each(buttons(), function (btn) {
        paint(btn, mode);
      });
    }

    function toggle() {
      var cur = readMode();
      var pos = idxOf(MODE_ORDER, cur);
      if (pos < 0) pos = 0;
      var next = MODE_ORDER[(pos + 1) % MODE_ORDER.length];
      if (next === 'auto') storeDel(THEME_KEY);
      else storeSet(THEME_KEY, next);
      apply(next);
    }

    // 예전 글 페이지처럼 버튼이 없는 화면에서도 토글이 생기게 한다.
    function ensure() {
      if (buttons().length) return;
      var header = document.querySelector('.site-header');
      if (!header) return;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-toggle';
      btn.setAttribute('data-theme-toggle', '');

      var icon = document.createElement('span');
      icon.className = 'theme-toggle__icon';
      icon.setAttribute('aria-hidden', 'true');

      var label = document.createElement('span');
      label.className = 'theme-toggle__label';

      btn.appendChild(icon);
      btn.appendChild(label);

      var row = header.querySelector('.header-row');
      if (row) row.appendChild(btn);
      else {
        btn.className = 'theme-toggle theme-toggle--floating';
        (header.querySelector('.wrap') || header).appendChild(btn);
      }
    }

    function init() {
      ensure();
      apply(readMode());

      each(buttons(), function (btn) {
        btn.addEventListener('click', toggle);
      });

      if (mq) {
        var onChange = function () {
          if (readMode() === 'auto') apply('auto');
        };
        if (mq.addEventListener) mq.addEventListener('change', onChange);
        else if (mq.addListener) mq.addListener(onChange);
      }
    }

    return { init: init };
  })();

  /* ── 2. 목록: 검색 · 필터 ───────────────── */
  function initFilter() {
    var list = document.querySelector('.post-list');
    if (!list) return;

    var catBox = document.getElementById('cat-chips');
    var tagBox = document.getElementById('tag-chips');
    var input = document.getElementById('search-input');
    var clearBtn = document.getElementById('search-clear');
    var resultLine = document.getElementById('result-line');
    var emptyBox = document.getElementById('empty-state');
    var resetBtn = document.getElementById('reset-filters');
    var countEl = document.getElementById('post-count');

    var state = { q: '', cat: '', tag: '' };
    var urlTimer = 0;

    /* 카드 정보 모으기 */
    function splitTags(raw) {
      var out = [];
      var parts = String(raw || '').split(',');
      for (var i = 0; i < parts.length; i++) {
        var t = trim(parts[i]);
        if (t) out.push(t);
      }
      return out;
    }

    var items = [];
    each(list.children, function (li) {
      if (!li || li.tagName !== 'LI') return;
      var a = li.querySelector('a.card');
      if (!a) return;

      var chipEl = a.querySelector('.chip');
      var timeEl = a.querySelector('time');
      var h3 = a.querySelector('h3');
      var pEl = a.querySelector('p');

      var category = trim(li.getAttribute('data-category') || (chipEl ? chipEl.textContent : '')).replace(/\s+/g, ' ');
      var tags = splitTags(li.getAttribute('data-tags'));
      var keywords = li.getAttribute('data-keywords') || '';
      var title = h3 ? trim(h3.textContent).replace(/\s+/g, ' ') : '';
      var summary = pEl ? trim(pEl.textContent).replace(/\s+/g, ' ') : '';
      var date = timeEl ? timeEl.getAttribute('datetime') || '' : '';
      var dateText = timeEl ? trim(timeEl.textContent) : '';

      items.push({
        li: li,
        category: category,
        tags: tags,
        titleEl: h3,
        summaryEl: pEl,
        title: title,
        summary: summary,
        date: date,
        hay: norm([category, tags.join(' '), keywords, title, summary, date, dateText].join(' '))
      });
    });

    if (!items.length) return;

    /* 칩 만들기 */
    var cats = [];
    var tags = [];
    each(items, function (it) {
      if (it.category && idxOf(cats, it.category) < 0) cats.push(it.category);
      each(it.tags, function (t) {
        if (idxOf(tags, t) < 0) tags.push(t);
      });
    });

    var catChips = [];
    var tagChips = [];

    function makeChip(label, value, isTag) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fchip' + (isTag ? ' fchip--tag' : '');
      b.setAttribute('data-value', value);
      b.setAttribute('aria-pressed', 'false');

      var t = document.createElement('span');
      t.className = 'fchip__t';
      t.textContent = label;

      var n = document.createElement('span');
      n.className = 'n';
      n.textContent = '0';

      b.appendChild(t);
      b.appendChild(n);

      b.addEventListener('click', function () {
        if (isTag) state.tag = state.tag === value ? '' : value;
        else state.cat = value;
        render();
        syncUrlNow();
      });

      return b;
    }

    function buildChips(box, values, isTag) {
      if (!box) return [];
      if (!values.length) {
        box.hidden = true;
        return [];
      }
      box.hidden = false;

      var made = [makeChip('전체', '', isTag)];
      box.appendChild(made[0]);

      for (var i = 0; i < values.length; i++) {
        var chip = makeChip(values[i], values[i], isTag);
        box.appendChild(chip);
        made.push(chip);
      }
      return made;
    }

    /* 검색어 · 필터 계산 */
    function tokens() {
      var s = norm(state.q);
      if (!s) return [];
      var parts = s.split(' ');
      var out = [];
      for (var i = 0; i < parts.length; i++) if (parts[i]) out.push(parts[i]);
      return out;
    }

    function pass(it, cat, tag, toks) {
      if (cat && it.category !== cat) return false;
      if (tag && idxOf(it.tags, tag) < 0) return false;
      for (var i = 0; i < toks.length; i++) {
        if (it.hay.indexOf(toks[i]) < 0) return false;
      }
      return true;
    }

    function escapeRe(s) {
      return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function escapeHtml(s) {
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function markHtml(text, toks) {
      if (!toks.length) return escapeHtml(text);
      var re;
      try {
        re = new RegExp('(' + toks.map(escapeRe).join('|') + ')', 'gi');
      } catch (e) {
        return escapeHtml(text);
      }
      var out = '';
      var last = 0;
      var m;
      while ((m = re.exec(text)) !== null) {
        out += escapeHtml(text.slice(last, m.index));
        out += '<mark class="hit">' + escapeHtml(m[0]) + '</mark>';
        last = m.index + m[0].length;
        if (m.index === re.lastIndex) re.lastIndex++;
      }
      out += escapeHtml(text.slice(last));
      return out;
    }

    function paintText(it, toks) {
      if (it.titleEl) it.titleEl.innerHTML = markHtml(it.title, toks);
      if (it.summaryEl) it.summaryEl.innerHTML = markHtml(it.summary, toks);
    }

    function countFacet(kind, value, toks) {
      var n = 0;
      for (var i = 0; i < items.length; i++) {
        var cat = kind === 'cat' ? value : state.cat;
        var tag = kind === 'tag' ? value : state.tag;
        if (pass(items[i], cat, tag, toks)) n++;
      }
      return n;
    }

    function setChip(chip, n, pressed) {
      var num = chip.querySelector('.n');
      if (num) num.textContent = String(n);
      chip.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      if (n === 0 && !pressed) chip.setAttribute('disabled', 'disabled');
      else chip.removeAttribute('disabled');
    }

    function updateChips(toks) {
      var i, chip, value;
      for (i = 0; i < catChips.length; i++) {
        chip = catChips[i];
        value = chip.getAttribute('data-value');
        setChip(chip, countFacet('cat', value, toks), value === state.cat);
      }
      for (i = 0; i < tagChips.length; i++) {
        chip = tagChips[i];
        value = chip.getAttribute('data-value');
        setChip(chip, countFacet('tag', value, toks), value === state.tag);
      }
    }

    function describe(shown) {
      var parts = [];
      if (state.q) parts.push('“' + trim(state.q) + '”');
      if (state.cat) parts.push(state.cat);
      if (state.tag) parts.push('#' + state.tag);
      if (!parts.length) return '';
      return parts.join(' · ') + ' → ' + shown + '편';
    }

    function render() {
      var toks = tokens();
      var shown = 0;

      each(items, function (it) {
        var ok = pass(it, state.cat, state.tag, toks);
        it.li.hidden = !ok;
        if (ok) shown++;
        paintText(it, ok ? toks : []);
      });

      updateChips(toks);

      if (countEl) countEl.textContent = '모두 ' + items.length + '편';
      if (resultLine) resultLine.textContent = describe(shown);
      if (emptyBox) emptyBox.hidden = shown !== 0;
      if (clearBtn) clearBtn.hidden = trim(state.q) === '';
    }

    /* 주소창 공유(?q=&cat=&tag=) */
    function readUrl() {
      var qs = String(window.location.search || '').replace(/^\?/, '');
      if (!qs) return;
      var parts = qs.split('&');
      for (var i = 0; i < parts.length; i++) {
        if (!parts[i]) continue;
        var pair = parts[i].split('=');
        var key = pair[0];
        var val = '';
        try {
          val = decodeURIComponent((pair[1] || '').replace(/\+/g, ' '));
        } catch (e) {
          val = pair[1] || '';
        }
        if (key === 'q') state.q = val;
        else if (key === 'cat' && idxOf(cats, val) >= 0) state.cat = val;
        else if (key === 'tag' && idxOf(tags, val) >= 0) state.tag = val;
      }
    }

    function syncUrlNow() {
      if (!window.history || !window.history.replaceState) return;
      var parts = [];
      if (trim(state.q)) parts.push('q=' + encodeURIComponent(trim(state.q)));
      if (state.cat) parts.push('cat=' + encodeURIComponent(state.cat));
      if (state.tag) parts.push('tag=' + encodeURIComponent(state.tag));
      var url = window.location.pathname + (parts.length ? '?' + parts.join('&') : '') + (window.location.hash || '');
      try {
        window.history.replaceState(null, '', url);
      } catch (e) {}
    }

    function syncUrl() {
      if (urlTimer) window.clearTimeout(urlTimer);
      urlTimer = window.setTimeout(function () {
        urlTimer = 0;
        syncUrlNow();
      }, 250);
    }

    /* 최근 일주일 글에 NEW 표시 */
    function markNew() {
      var now = new Date();
      var todayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      each(items, function (it) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(it.date || '');
        if (!m) return;
        var ms = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10)).getTime();
        var days = Math.round((todayMs - ms) / 86400000);
        if (days < 0 || days > 6) return;
        var meta = it.li.querySelector('.card-meta');
        if (!meta || meta.querySelector('.badge-new')) return;
        var badge = document.createElement('span');
        badge.className = 'badge-new';
        badge.textContent = 'NEW';
        var views = meta.querySelector('[data-view-count]');
        if (views) meta.insertBefore(badge, views);
        else meta.appendChild(badge);
      });
    }

    /* 이벤트 */
    function reset() {
      state.q = '';
      state.cat = '';
      state.tag = '';
      if (input) input.value = '';
      render();
      syncUrlNow();
      if (input) safe(function () { input.focus(); });
    }

    if (input) {
      input.addEventListener('input', function () {
        state.q = input.value;
        render();
        syncUrl();
      });
      input.addEventListener('keydown', function (e) {
        var key = e.key || '';
        if (key === 'Escape' || e.keyCode === 27) {
          if (input.value) {
            input.value = '';
            state.q = '';
            render();
            syncUrlNow();
          }
        }
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        if (input) input.value = '';
        state.q = '';
        render();
        syncUrlNow();
        if (input) safe(function () { input.focus(); });
      });
    }

    if (resetBtn) resetBtn.addEventListener('click', reset);

    document.addEventListener('keydown', function (e) {
      if (!input) return;
      var t = e.target || {};
      var tagName = t.tagName || '';
      if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT' || t.isContentEditable) return;
      if ((e.key === '/' || e.keyCode === 191) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        safe(function () { input.focus(); });
      }
    });

    /* 시작 */
    readUrl();
    if (input && state.q) input.value = state.q;
    catChips = buildChips(catBox, cats, false);
    tagChips = buildChips(tagBox, tags, true);
    markNew();
    render();
    if (state.q || state.cat || state.tag) syncUrlNow();
  }

  /* ── 3. 글: 목차 · 진행률 · 확대 ─────────── */
  function initPost() {
    var prose = document.querySelector('.prose');
    if (!prose) return;

    addReadTime(prose);
    var toc = buildToc(prose);
    addCopyButton();
    initLightbox(prose);
    initScrollUi(toc);
  }

  function addReadTime(prose) {
    var meta = document.querySelector('.post-head .card-meta');
    if (!meta) return;
    var chars = String(prose.textContent || '').replace(/\s/g, '').length;
    if (!chars) return;
    var mins = Math.max(1, Math.round(chars / 450));
    var span = document.createElement('span');
    span.className = 'read-time';
    span.textContent = '약 ' + mins + '분';
    meta.appendChild(span);
  }

  function buildToc(prose) {
    var heads = prose.querySelectorAll('h2, h3');
    if (!heads || heads.length < 2) return null;

    var used = {};
    var entries = [];
    var ol = document.createElement('ol');
    ol.className = 'toc__list';

    each(heads, function (h, i) {
      var text = trim(h.textContent).replace(/\s+/g, ' ');
      if (!text) return;

      var id = h.id;
      if (!id) {
        id = makeId(text, i, used);
        h.id = id;
      }
      used[id] = true;

      var li = document.createElement('li');
      li.className = 'toc__item toc__item--' + String(h.tagName).toLowerCase();

      var a = document.createElement('a');
      a.className = 'toc__link';
      a.href = '#' + id;
      a.textContent = text;

      li.appendChild(a);
      ol.appendChild(li);
      entries.push({ id: id, el: h, link: a });
    });

    if (!entries.length) return null;

    var details = document.createElement('details');
    details.className = 'toc';
    details.id = 'toc';

    var summary = document.createElement('summary');
    summary.className = 'toc__summary';

    var title = document.createElement('span');
    title.className = 'toc__title';
    title.textContent = '목차';

    var count = document.createElement('span');
    count.className = 'toc__count';
    count.textContent = String(entries.length);

    var chev = document.createElement('span');
    chev.className = 'toc__chev';
    chev.setAttribute('aria-hidden', 'true');
    chev.textContent = '▾';

    summary.appendChild(title);
    summary.appendChild(count);
    summary.appendChild(chev);
    details.appendChild(summary);
    details.appendChild(ol);

    var wide = window.innerWidth ? window.innerWidth >= 760 : true;
    details.open = wide;

    prose.parentNode.insertBefore(details, prose);

    return entries;
  }

  function makeId(text, i, used) {
    var s = String(text)
      .toLowerCase()
      .replace(/[^0-9a-z\uac00-\ud7a3\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    if (!s) s = 'section-' + (i + 1);
    var base = 'sec-' + s.slice(0, 40);
    var id = base;
    var n = 2;
    while (used[id]) {
      id = base + '-' + n;
      n++;
    }
    return id;
  }

  function addCopyButton() {
    var meta = document.querySelector('.post-head .card-meta');
    if (!meta) return;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'meta-btn';
    btn.textContent = '링크 복사';

    var timer = 0;
    btn.addEventListener('click', function () {
      copyText(window.location.href, function (ok) {
        btn.textContent = ok ? '복사했어요' : '복사 실패';
        if (timer) window.clearTimeout(timer);
        timer = window.setTimeout(function () {
          timer = 0;
          btn.textContent = '링크 복사';
        }, 1800);
      });
    });

    meta.appendChild(btn);
  }

  function copyText(text, done) {
    var finished = false;

    function finish(ok) {
      if (finished) return;
      finished = true;
      if (done) done(ok);
    }

    function legacy() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      var ok = false;
      try {
        ta.select();
        ta.setSelectionRange(0, text.length);
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      document.body.removeChild(ta);
      finish(!!ok);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        navigator.clipboard.writeText(text).then(function () {
          finish(true);
        }, function () {
          legacy();
        });
        return;
      } catch (e) {}
    }
    legacy();
  }

  function initLightbox(prose) {
    each(prose.querySelectorAll('img'), function (img) {
      if (hasLinkAncestor(img)) return;
      img.className = (img.className ? img.className + ' ' : '') + 'zoomable';
      img.setAttribute('role', 'button');
      img.setAttribute('tabindex', '0');

      img.addEventListener('click', function (e) {
        if (e) e.preventDefault();
        openLightbox(img);
      });
      img.addEventListener('keydown', function (e) {
        var key = e.key || '';
        if (key === 'Enter' || key === ' ' || e.keyCode === 13 || e.keyCode === 32) {
          e.preventDefault();
          openLightbox(img);
        }
      });
    });
  }

  function hasLinkAncestor(el) {
    var node = el ? el.parentNode : null;
    while (node && node.nodeType === 1) {
      if (String(node.tagName).toLowerCase() === 'a') return true;
      node = node.parentNode;
    }
    return false;
  }

  function openLightbox(img) {
    var box = document.createElement('div');
    box.className = 'lightbox';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', '이미지 크게 보기');

    var big = document.createElement('img');
    big.src = img.currentSrc || img.src;
    big.alt = img.alt || '';

    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'lightbox__close';
    close.setAttribute('aria-label', '닫기');
    close.textContent = '✕';

    box.appendChild(big);
    box.appendChild(close);

    var lastFocus = document.activeElement;

    function onKey(e) {
      var key = e.key || '';
      if (key === 'Escape' || e.keyCode === 27) closeBox();
    }

    function closeBox() {
      document.removeEventListener('keydown', onKey);
      safe(function () {
        document.body.classList.remove('is-locked');
      });
      if (box.parentNode) box.parentNode.removeChild(box);
      if (lastFocus && lastFocus.focus) safe(function () { lastFocus.focus(); });
    }

    box.addEventListener('click', function (e) {
      var t = e.target;
      if (t === box || t === close) closeBox();
    });
    close.addEventListener('click', closeBox);

    document.addEventListener('keydown', onKey);
    document.body.appendChild(box);
    safe(function () {
      document.body.classList.add('is-locked');
    });
    safe(function () {
      close.focus();
    });
  }

  function initScrollUi(toc) {
    var doc = document.documentElement;

    var bar = document.createElement('div');
    bar.className = 'read-progress';
    var fill = document.createElement('span');
    fill.className = 'read-progress__bar';
    bar.appendChild(fill);

    var topBtn = document.createElement('button');
    topBtn.type = 'button';
    topBtn.className = 'to-top';
    topBtn.setAttribute('aria-label', '맨 위로');
    topBtn.textContent = '↑';
    topBtn.addEventListener('click', function () {
      var smooth = true;
      try {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (e) {
        smooth = false;
      }
      if (!smooth) safe(function () { window.scrollTo(0, 0); });
    });

    safe(function () {
      document.body.appendChild(bar);
      document.body.appendChild(topBtn);
    });

    var raf = 0;

    function update() {
      var y = window.pageYOffset || doc.scrollTop || 0;
      var max = (doc.scrollHeight || 0) - (window.innerHeight || 0);
      var pct = max > 0 ? (y / max) * 100 : 0;
      if (pct > 100) pct = 100;
      if (pct < 0) pct = 0;
      fill.style.width = pct.toFixed(2) + '%';

      if (y > 700) safe(function () { topBtn.classList.add('is-on'); });
      else safe(function () { topBtn.classList.remove('is-on'); });

      spy(y);
    }

    function spy(y) {
      if (!toc || !toc.length) return;
      var current = 0;
      for (var i = 0; i < toc.length; i++) {
        var top = toc[i].el.getBoundingClientRect().top;
        if (top <= 120) current = i;
        else break;
      }
      for (var k = 0; k < toc.length; k++) {
        var link = toc[k].link;
        if (k === current) {
          if (!link.classList.contains('is-active')) link.classList.add('is-active');
          link.setAttribute('aria-current', 'location');
        } else {
          if (link.classList.contains('is-active')) link.classList.remove('is-active');
          if (link.getAttribute('aria-current')) link.removeAttribute('aria-current');
        }
      }
    }

    function schedule() {
      if (raf) return;
      if (window.requestAnimationFrame) {
        raf = window.requestAnimationFrame(function () {
          raf = 0;
          update();
        });
      } else {
        raf = window.setTimeout(function () {
          raf = 0;
          update();
        }, 16);
      }
    }

    window.addEventListener('scroll', schedule, false);
    window.addEventListener('resize', schedule, false);
    window.addEventListener('load', schedule, false);
    update();
  }

  /* ── 4. 조회수 ──────────────────────────── */
  var Views = (function () {
    /* API 호출: 2xx + JSON 이고 ok:true 일 때만 data 를 넘긴다. 실패는 조용히 null. */
    function request(method, url, payload, done) {
      var finished = false;

      function finish(data) {
        if (finished) return;
        finished = true;
        if (done) done(data);
      }

      var xhr;
      try {
        xhr = new XMLHttpRequest();
        xhr.open(method, url, true);
        xhr.timeout = VIEWS_TIMEOUT;
      } catch (e) {
        finish(null);
        return;
      }

      if (payload) {
        try {
          xhr.setRequestHeader('Content-Type', 'application/json');
        } catch (e) {}
      }

      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        var data = null;
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            data = JSON.parse(xhr.responseText);
          } catch (e) {
            data = null;
          }
        }
        finish(data);
      };
      xhr.ontimeout = function () {
        finish(null);
      };
      xhr.onerror = function () {
        finish(null);
      };
      xhr.onabort = function () {
        finish(null);
      };

      try {
        xhr.send(payload ? JSON.stringify(payload) : null);
      } catch (e) {
        finish(null);
      }
    }

    function paint(el, count) {
      var n = Number(count);
      if (!el || !isFinite(n) || n < 0) return;
      var num = el.querySelector('[data-view-count-n]');
      if (num) num.textContent = String(Math.floor(n));
      else el.textContent = '조회 ' + Math.floor(n);
      el.setAttribute('aria-label', '조회수 ' + Math.floor(n) + '회');
      el.hidden = false;
    }

    function slugOf(el) {
      var node = el;
      while (node && node.nodeType === 1) {
        var slug = node.getAttribute ? trim(node.getAttribute('data-view-slug')) : '';
        if (slug) return slug;
        node = node.parentNode;
      }
      return '';
    }

    /* 목록: ?action=list 한 번으로 모든 카드의 조회수를 채운다(증가 없음) */
    function initList() {
      var list = document.querySelector('.post-list');
      if (!list) return;

      var targets = [];
      each(list.querySelectorAll('[data-view-count]'), function (el) {
        var slug = slugOf(el);
        if (slug && VIEWS_SLUG_RE.test(slug)) targets.push({ el: el, slug: slug });
      });
      if (!targets.length) return;

      request('GET', VIEWS_API + '?action=list', null, function (data) {
        if (!data || data.ok !== true || !data.counts || typeof data.counts !== 'object') return;
        each(targets, function (t) {
          if (!Object.prototype.hasOwnProperty.call(data.counts, t.slug)) return;
          paint(t.el, data.counts[t.slug]);
        });
      });
    }

    /* 글 상세: 6시간 안에 이미 본 글이면 get, 아니면 hit */
    function initPost() {
      var head = document.querySelector('.post-head');
      if (!head) return;

      var el = head.querySelector('[data-view-count]');
      var slug = trim(head.getAttribute('data-view-slug') || '');
      if (!el || !slug || !VIEWS_SLUG_RE.test(slug)) return;

      var now = (new Date()).getTime();
      var seenKey = VIEWS_SEEN_KEY + slug;
      var stamp = parseInt(storeGet(seenKey), 10);
      var seen = !isNaN(stamp) && stamp > 0 && now >= stamp && now - stamp < VIEWS_SEEN_TTL;

      if (seen) {
        request('GET', VIEWS_API + '?action=get&slug=' + encodeURIComponent(slug), null, function (data) {
          if (data && data.ok === true) paint(el, data.count);
        });
        return;
      }

      request('POST', VIEWS_API, { action: 'hit', slug: slug }, function (data) {
        if (data && data.ok === true) {
          paint(el, data.count);
          storeSet(seenKey, String(now));
        }
      });
    }

    function init() {
      initList();
      initPost();
    }

    return { init: init };
  })();

  /* ── 시작 ─────────────────────────────── */
  function boot() {
    safe(Theme.init);
    safe(initFilter);
    safe(initPost);
    safe(Views.init);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
