/* BigCat Learning Hub — Owner-only Reflections entry & reverse-link badge.
 *
 * Strictly zero-noise for regular visitors: makes NO network request unless
 * localStorage already holds both `bigcat-session` and the Owner's email
 * (server-side still enforces QUIZ_PRIORITY_USER on every endpoint).
 */
(function () {
  'use strict';

  var API = 'https://bigcat-engage.cissychen.workers.dev';
  var OWNER_EMAIL = 'chengchen0802@gmail.com';
  var SESSION_KEY = 'bigcat-session';
  var EMAIL_KEY = 'bigcat-email';

  var sess = '';
  var email = '';
  try {
    sess = localStorage.getItem(SESSION_KEY) || '';
    email = (localStorage.getItem(EMAIL_KEY) || '').trim().toLowerCase();
  } catch (e) {}
  if (!sess || email !== OWNER_EMAIL) return;

  var path = location.pathname || '/';
  var isEn = (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0 ||
    /\.en\.html$/i.test(path);

  // 1) Hub landing page: add "🪞 我的反思" pill next to "📝 我的笔记"
  if (path === '/' || path === '/index.zh.html' || path === '/index.en.html') {
    var topLinks = document.querySelector('.top-links');
    if (topLinks && !document.getElementById('bigcat-reflections-link')) {
      var a = document.createElement('a');
      a.id = 'bigcat-reflections-link';
      a.className = 'notes-link';
      a.href = '/reflections.html';
      a.textContent = isEn ? '🪞 Reflections' : '🪞 我的反思';
      topLinks.appendChild(a);
    }
    return;
  }

  // 2) Skip utility/index pages; only run on content articles.
  var skipRe = /^\/(reflections|notes|account|quiz|offline|confirm|unsubscribe|404)(\.en)?\.html$/i;
  if (skipRe.test(path)) return;
  var parts = path.split('/').filter(Boolean);
  if (parts.length < 2) return;
  var last = parts[parts.length - 1];
  if (last === 'index.html' || last === 'index.en.html') return;

  // Canonicalize page key identically to engage-backend & quiz-tools
  var pageKey = path;
  if (path === '/thinker-arena/debate.html' || path === '/thinker-arena/debate.en.html') {
    var sp = new URLSearchParams(location.search);
    var slug = sp.get('d');
    if (!slug) return;
    pageKey = '/thinker-arena/debate.html?d=' + slug;
  } else {
    pageKey = pageKey.replace(/\.en\.html$/i, '.html').replace(/-(plain|deep)\.html$/i, '-deep.html');
  }

  var cacheKey = 'bigcat-rbadge:' + pageKey;
  function loadCached() {
    try {
      var raw = sessionStorage.getItem(cacheKey);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (Date.now() - parsed.ts > 5 * 60 * 1000) return null;
      return parsed.items || [];
    } catch (e) { return null; }
  }
  function saveCached(items) {
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), items: items }));
    } catch (e) {}
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderBadge(items) {
    if (!items || !items.length) return;
    if (document.getElementById('bigcat-rbadge-wrap')) return;

    var wrap = document.createElement('div');
    wrap.id = 'bigcat-rbadge-wrap';
    wrap.style.cssText = 'position:fixed;bottom:18px;left:16px;z-index:990;font-family:-apple-system,"SF Pro Display","Noto Serif SC",sans-serif';

    var pop = document.createElement('div');
    pop.style.cssText = [
      'display:none',
      'position:absolute',
      'bottom:42px',
      'left:0',
      'width:min(320px,calc(100vw - 32px))',
      'background:rgba(20,24,44,0.96)',
      'backdrop-filter:blur(14px)',
      'border:1px solid rgba(123,97,255,0.42)',
      'border-radius:14px',
      'padding:10px',
      'box-shadow:0 12px 30px rgba(0,0,0,0.45)',
      'color:#e4e6eb'
    ].join(';');

    pop.innerHTML = items.map(function (it) {
      var kind = it.kind === 'principle' ? (isEn ? 'OS' : '个人 OS') : (isEn ? 'Entry' : '复盘');
      return '<a href="/reflections.html#id=' + encodeURIComponent(it.id) + '" ' +
        'style="display:block;padding:8px 10px;border-radius:10px;text-decoration:none;color:inherit;margin-bottom:4px;background:rgba(255,255,255,0.04)">' +
        '<div style="font-size:11px;color:#a5b4fc;margin-bottom:2px">[' + esc(kind) + '] ' + esc(it.date || '') + '</div>' +
        '<div style="font-size:13px;font-weight:700;color:#fff">' + esc(it.title) + '</div>' +
        (it.why ? '<div style="font-size:12px;color:#94a3b8;margin-top:2px;line-height:1.4">' + esc(it.why) + '</div>' : '') +
        '</a>';
    }).join('');

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = isEn
      ? ('🪞 ' + items.length + ' Reflection' + (items.length > 1 ? 's' : ''))
      : ('🪞 关联 ' + items.length + ' 篇反思');
    btn.style.cssText = [
      'padding:7px 13px',
      'border-radius:18px',
      'background:rgba(20,24,44,0.88)',
      'backdrop-filter:blur(10px)',
      'border:1px solid rgba(123,97,255,0.48)',
      'color:#e2e8f0',
      'font-size:12.5px',
      'font-weight:600',
      'cursor:pointer',
      'box-shadow:0 4px 16px rgba(0,0,0,0.3)'
    ].join(';');

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      pop.style.display = pop.style.display === 'none' ? 'block' : 'none';
    });
    document.addEventListener('click', function (e) {
      if (!wrap.contains(e.target)) pop.style.display = 'none';
    });

    wrap.appendChild(pop);
    wrap.appendChild(btn);
    (document.body || document.documentElement).appendChild(wrap);
  }

  var cached = loadCached();
  if (cached !== null) {
    renderBadge(cached);
    return;
  }

  fetch(API + '/reflections-for-page', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session: sess, page: pageKey })
  }).then(function (r) {
    if (!r.ok) return null;
    return r.json();
  }).then(function (d) {
    if (!d || !d.ok) return;
    var items = d.reflections || [];
    saveCached(items);
    renderBadge(items);
  }).catch(function () {});
})();
