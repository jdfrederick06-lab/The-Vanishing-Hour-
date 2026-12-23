/* =====================================================================
   THE VANISHING HOUR — the Bebbit wall (wall.html), for a projector or TV.
   Dec 23 rebuild (Jacob: "it lacks the flawlessness and animation"):
   nothing is ever redrawn wholesale. The featured post cross-fades into the next one, its words
   arrive one after another and photos drift slowly; a thin bar shows when the next post comes up.
   New posts slide into "Just posted" while the others glide down; numbers count up; the clock
   ticks every second. Shows what players see: never who REALLY posted something, never deleted
   posts or ones the room voted down. Host only (it reads the whole night). F = full screen.
   ===================================================================== */
(function () {
  const root = $('#root');
  const host = Session.host() || Session.lastHost();
  if (!host) { root.innerHTML = `<div class="wl-lock"><span class="wl-logo big">b</span><p>The Bebbit wall opens from the host console (Now &gt; Quick actions &gt; Bebbit wall), on a computer where a host is signed in.</p></div>`; return; }

  const ROTATE = 10000, PIN_MS = 60000, SIDE = 6, B = Bebbit;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let featIdx = 0, jumpId = null, curId = null, lastNewest = 0, first = true, featStart = 0, featLen = ROTATE;

  const name = p => B.shown(B.who(p.by));
  const handle = p => '@' + B.prof(p.by).handle;
  const avatar = (p, big) => { const a = B.who(p.by); return `<span class="wl-av${big ? ' big' : ''}${a.sys ? ' sys' : ''}" style="${a.sys ? '' : B.tint(a.name)}">${a.sys ? 'b' : esc(initials(a.name))}</span>`; };
  const tags = p => (p.tags || []).map(t => G.byId(t)).filter(Boolean);
  const live = s => B.list(s).filter(p => !p.deleted && !B.buried(s, p) && (p.text || B.safeImg(p.photo)));
  const hot = (s, p) => (Math.max(0, B.nVotes(s, p.id)) + B.comments(s, p.id).length * .5 + 1 + (B.safeImg(p.photo) ? 1.5 : 0)) / Math.pow((Date.now() - p.at) / 60000 + 8, .9);
  const ICON = {
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5l7 8h-4.5v6h-5v-6H5z"/></svg>',
    talk: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14v10H10l-5 4z"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z"/></svg>'
  };

  root.innerHTML = `<div class="wl-bg" aria-hidden="true"><i class="o1"></i><i class="o2"></i><i class="o3"></i></div>
    <header class="wl-top"><span class="wl-logo">b</span><div class="wl-brand"><b>bebbit</b><span>b/thegala · live from the Ashgrove Gala</span></div><div class="wl-live" id="live"></div></header>
    <main class="wl-main">
      <section class="wl-stage-wrap"><div class="wl-stage" id="stage"></div><div class="wl-under"><div class="wl-prog"><i id="prog"></i></div><div class="wl-dots" id="dots"></div></div></section>
      <aside class="wl-side"><h2><span class="wl-ping" id="ping"></span>Just posted</h2><div class="wl-stream" id="stream"></div></aside>
    </main>
    <footer class="wl-foot"><div class="wl-stats" id="stats"></div><div class="wl-trend" id="trend"></div><div class="wl-cta">Post from your phone · open <b>Bebbit</b></div></footer>`;

  /* ---------- the featured post: two layers, the old one leaves as the new one arrives ---------- */
  function words(text) {
    return esc(text).split(/(\s+)/).map((w, i) => /^\s+$/.test(w) ? w : `<span style="--i:${Math.min(i >> 1, 36)}">${w}</span>`).join('');
  }
  function card(s, p, pinned) {
    if (!p) return `<article class="wl-card wl-empty"><span class="wl-logo big">b</span><b>The feed is waiting</b><p>Post a photo or a hot take on Bebbit, and it could end up right here.</p></article>`;
    const img = B.safeImg(p.photo), tg = tags(p), short = !img && (p.text || '').length < 110;
    return `<article class="wl-card${img ? ' has-img' : ''}" data-id="${p.id}">
      ${img ? `<div class="wl-img"><img alt="" src="${img}"></div>` : ''}
      <div class="wl-body">
        ${pinned ? `<span class="wl-spot">${ICON.star}Spotlight</span>` : ''}
        <div class="wl-by">${avatar(p, true)}<div><b>${esc(name(p))}</b><span>${esc(handle(p))} · <time data-at="${p.at}">${B.ago(p.at)}</time></span></div></div>
        ${p.text ? `<p class="wl-text${short ? ' huge' : ''}">${words(p.text)}</p>` : ''}
        ${tg.length ? `<div class="wl-tags"><span class="wl-with">with</span>${tg.map((t, i) => `<span class="wl-tag" style="--i:${i}">${esc(t.name)}</span>`).join('')}</div>` : ''}
        <div class="wl-meta"><span class="wl-n" data-k="v">${ICON.up}<b>${B.nVotes(s, p.id)}</b></span><span class="wl-n" data-k="c">${ICON.talk}<b>${B.comments(s, p.id).length}</b></span></div>
      </div></article>`;
  }
  function bump(el, v) { const b = el && el.querySelector('b'); if (!b || b.textContent === String(v)) return; b.textContent = v; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  function showFeatured(s, p, pinned, len) {
    const stage = $('#stage'), id = p ? p.id + (pinned ? ':pin' : '') : 'none', cur = stage.querySelector('.wl-card.cur');
    if (stage.dataset.id === id && cur) {   /* same post: update its numbers in place, no re-animation */
      if (p) { bump(cur.querySelector('[data-k="v"]'), B.nVotes(s, p.id)); bump(cur.querySelector('[data-k="c"]'), B.comments(s, p.id).length); }
      return;
    }
    stage.dataset.id = id;
    if (cur) { cur.classList.remove('cur'); cur.classList.add('out'); setTimeout(() => cur.remove(), 1000); }
    const box = document.createElement('div'); box.innerHTML = card(s, p, pinned);
    const el = box.firstElementChild; el.classList.add('cur'); stage.appendChild(el);
    featStart = Date.now(); featLen = len;
    const bar = $('#prog'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = p ? `wlProg ${len}ms linear forwards` : 'none';
  }

  /* ---------- Just posted: rows are kept and moved, never rebuilt ---------- */
  function rowEl(p) {
    const img = B.safeImg(p.photo), el = document.createElement('div');
    el.className = 'wl-row'; el.dataset.id = p.id;
    el.innerHTML = `${avatar(p)}<div class="wl-rb"><b>${esc(name(p))}<time data-at="${p.at}">${B.ago(p.at)}</time></b><p>${p.text ? esc(p.text.length > 120 ? p.text.slice(0, 118) + '…' : p.text) : '<em>shared a photo</em>'}</p></div>${img ? `<img alt="" src="${img}">` : ''}`;
    return el;
  }
  function syncStream(list) {
    const box = $('#stream'), want = list.map(p => p.id), before = new Map();
    box.querySelectorAll('.wl-row').forEach(n => before.set(n.dataset.id, n.getBoundingClientRect().top));
    box.querySelectorAll('.wl-row').forEach(n => { if (!want.includes(n.dataset.id)) n.remove(); });
    let added = 0;
    list.forEach((p, i) => {
      let n = box.querySelector(`.wl-row[data-id="${CSS.escape(p.id)}"]`);
      if (!n) { n = rowEl(p); if (!first) { n.classList.add('fresh'); added++; } }
      if (box.children[i] !== n) box.insertBefore(n, box.children[i] || null);
    });
    const none = box.querySelector('.wl-none');
    if (!list.length && !none) box.innerHTML = '<p class="wl-none">Nothing yet tonight.</p>'; else if (list.length && none) none.remove();
    if (!calm) box.querySelectorAll('.wl-row').forEach(n => {
      const was = before.get(n.dataset.id); if (was == null) return;
      const d = was - n.getBoundingClientRect().top; if (Math.abs(d) > 1) n.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
    if (added) { const pg = $('#ping'); pg.classList.remove('on'); void pg.offsetWidth; pg.classList.add('on'); }
  }

  /* ---------- numbers that count up ---------- */
  function countTo(el, n) {
    const from = Number(el.dataset.n || 0); el.dataset.n = n;
    if (calm || from === n) { el.textContent = n; return; }
    const t0 = performance.now(), dur = 900;
    const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(from + (n - from) * e); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function stats(s, posts) {
    const box = $('#stats');
    if (!box.children.length) box.innerHTML = [['posts', 'posts tonight'], ['votes', 'votes cast'], ['people', 'people posting'], ['photos', 'photos']].map(([k, l]) => `<div class="wl-stat"><b data-k="${k}">0</b><span>${l}</span></div>`).join('');
    const votes = posts.reduce((n, p) => n + B.ups(s, p.id) + B.downs(s, p.id), 0);
    const vals = { posts: posts.length, votes, people: new Set(posts.filter(p => !B.who(p.by).sys).map(p => p.by)).size, photos: posts.filter(p => B.safeImg(p.photo)).length };
    Object.entries(vals).forEach(([k, v]) => countTo(box.querySelector(`[data-k="${k}"]`), v));
    const tagN = {}; posts.forEach(p => (p.tags || []).forEach(t => { tagN[t] = (tagN[t] || 0) + 1; }));
    const trending = Object.entries(tagN).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => G.byId(id)).filter(Boolean);
    const html = trending.length ? `<span class="wl-tlabel">Most tagged</span>${trending.map((c, i) => `<span class="wl-tchip" style="--i:${i}">${esc(c.name)}</span>`).join('')}` : '';
    const tr = $('#trend'); if (tr.dataset.h !== html) { tr.dataset.h = html; tr.innerHTML = html; }
  }

  /* ---------- the clock, every second ---------- */
  function clock() {
    const s = DB.get() || {}, r = Clock.read(s), el = $('#live');
    const html = r.state === 'before' ? '<span class="wl-dot off"></span><span>Opens when the doors open</span>'
      : r.state === 'over' ? '<span class="wl-dot off"></span><span>That\'s the night</span>'
      : `<span class="wl-dot${r.state === 'paused' ? ' off' : ''}"></span><span>${esc(r.phase.name)}${r.state === 'paused' ? ' · paused' : ''}</span><em>${mmss(Math.max(0, r.remainGameMs))}</em>`;
    if (el.innerHTML !== html) el.innerHTML = html;
    document.querySelectorAll('time[data-at]').forEach(t => { const v = B.ago(Number(t.dataset.at)); if (t.textContent !== v) t.textContent = v; });
  }

  function render() {
    const s = DB.get() || {}, posts = live(s), byNew = posts.slice().sort((a, b) => b.at - a.at);
    const top = posts.slice().sort((a, b) => hot(s, b) - hot(s, a)).slice(0, 6);
    /* a brand-new photo jumps the queue once */
    const newest = byNew[0];
    if (newest && !first && newest.at > lastNewest && B.safeImg(newest.photo)) jumpId = newest.id;
    lastNewest = newest ? newest.at : lastNewest;
    /* the host can put any post up for a minute (Host > Worlds > Bebbit > Show on wall) */
    const pin = (s.wall || {}).pin, pinned = pin && Date.now() - pin.at < PIN_MS && posts.find(p => p.id === pin.id);
    /* hold the post on screen until its time is up, even if the votes reshuffle the order */
    const held = curId && Date.now() - featStart < featLen && posts.find(p => p.id === curId);
    const pick = pinned || (jumpId && posts.find(p => p.id === jumpId)) || held || top[featIdx % Math.max(1, top.length)];
    curId = pick ? pick.id : null;
    showFeatured(s, pick, !!pinned, pinned ? Math.max(1000, PIN_MS - (Date.now() - pin.at)) : ROTATE);
    const dots = pinned || !top.length ? '' : top.map((p, i) => `<i class="${pick && p.id === pick.id ? 'on' : ''}"></i>`).join('');
    const db = $('#dots'); if (db.dataset.h !== dots) { db.dataset.h = dots; db.innerHTML = dots; }
    syncStream(byNew.slice(0, SIDE));
    stats(s, posts);
    clock();
    first = false;
  }

  DB.on(render);
  /* turn the featured post over when its time is up (a pinned post stays for its minute) */
  setInterval(() => { if (Date.now() - featStart >= featLen) { if (jumpId) jumpId = null; else featIdx++; curId = null; render(); } }, 250);
  setInterval(clock, 1000);
  addEventListener('keydown', e => { if (e.key === 'f' || e.key === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => { }); } if (e.key === 'ArrowRight') { jumpId = null; featIdx++; curId = null; render(); } });
})();
