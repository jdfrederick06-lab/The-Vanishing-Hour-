/* =====================================================================
   THE VANISHING HOUR — the Bebbit wall (wall.html, Dec 19), for a projector or TV.
   The gala's Bebbit feed, live: one big featured post that changes every few seconds
   (the hottest posts, photos first), the newest posts down the side, and a line of
   numbers along the bottom. Shows what players see: never who REALLY posted something,
   never deleted posts or ones the room voted down. Host only (it reads the whole night).
   F = full screen.
   ===================================================================== */
(function () {
  const root = $('#root');
  const host = Session.host() || Session.lastHost();
  if (!host) { root.innerHTML = `<div class="wl-lock"><b>bebbit</b><p>The Bebbit wall opens from the host console (Now &gt; Quick actions &gt; Bebbit wall), on a computer where a host is signed in.</p></div>`; return; }

  const ROTATE = 9000, B = Bebbit;
  let featIdx = 0, featId = null, lastAt = 0, seenIds = null;

  const name = p => B.shown(B.who(p.by));
  const handle = p => '@' + B.prof(p.by).handle;
  const avatar = (p, big) => { const a = B.who(p.by); return `<span class="wl-av${big ? ' big' : ''}${a.sys ? ' sys' : ''}" style="${a.sys ? '' : B.tint(a.name)}">${a.sys ? 'b' : esc(initials(a.name))}</span>`; };
  const tags = p => (p.tags || []).map(t => G.byId(t)).filter(Boolean);
  const live = s => B.list(s).filter(p => !p.deleted && !B.buried(s, p) && (p.text || B.safeImg(p.photo)));
  const hot = (s, p) => (Math.max(0, B.nVotes(s, p.id)) + B.comments(s, p.id).length * .5 + 1 + (B.safeImg(p.photo) ? 1.5 : 0)) / Math.pow((Date.now() - p.at) / 60000 + 8, .9);

  const logo = '<span class="wl-logo" aria-hidden="true">b</span>';
  root.innerHTML = `<div class="wl-glow" aria-hidden="true"></div>
    <header class="wl-top">${logo}<div class="wl-brand"><b>bebbit</b><span>b/thegala</span></div>
      <div class="wl-live" id="live"></div></header>
    <main class="wl-main"><section class="wl-feat" id="feat"></section><aside class="wl-side"><h2>Just posted</h2><div id="stream"></div></aside></main>
    <footer class="wl-foot" id="foot"></footer>`;

  function feature(s, p) {
    if (!p) return `<div class="wl-empty"><b>The feed is quiet</b><p>Post a photo from the gala on Bebbit and it could end up up here.</p></div>`;
    const img = B.safeImg(p.photo), v = B.nVotes(s, p.id), c = B.comments(s, p.id).length, tg = tags(p);
    return `<article class="wl-card wl-in${img ? ' has-img' : ''}">
      ${img ? `<div class="wl-img"><img alt="" src="${img}"></div>` : ''}
      <div class="wl-body">
        <div class="wl-by">${avatar(p, true)}<div><b>${esc(name(p))}</b><span>${esc(handle(p))} · ${B.ago(p.at)}</span></div></div>
        ${p.text ? `<p class="wl-text${!img && p.text.length < 90 ? ' huge' : ''}">${esc(p.text)}</p>` : ''}
        ${tg.length ? `<div class="wl-tags">with ${tg.map(t => `<span>${esc(t.name)}</span>`).join('')}</div>` : ''}
        <div class="wl-meta"><span><i>▲</i> ${v}</span><span>💬 ${c}</span></div>
      </div></article>`;
  }
  function row(s, p, fresh) {
    const img = B.safeImg(p.photo);
    return `<div class="wl-row${fresh ? ' fresh' : ''}">${avatar(p)}<div class="wl-rb"><b>${esc(name(p))} <span>· ${B.ago(p.at)}</span></b>
      <p>${p.text ? esc(p.text.length > 110 ? p.text.slice(0, 108) + '…' : p.text) : '<em>shared a photo</em>'}</p></div>${img ? `<img alt="" src="${img}">` : ''}</div>`;
  }

  function render() {
    const s = DB.get() || {}, r = Clock.read(s);
    $('#live').innerHTML = r.state === 'before' ? '<span class="wl-dot off"></span>Opens when the doors open'
      : r.state === 'over' ? '<span class="wl-dot off"></span>That\'s the night'
      : `<span class="wl-dot"></span>${esc(r.phase.name)}${r.state === 'paused' ? ' · paused' : ''}<em>${Math.max(0, Math.ceil(r.remainGameMs / 60000))} min left</em>`;

    const posts = live(s), byNew = posts.slice().sort((a, b) => b.at - a.at);
    /* featured: the top few by heat, turning over every ROTATE ms; a brand-new photo jumps the queue */
    const top = posts.slice().sort((a, b) => hot(s, b) - hot(s, a)).slice(0, 6);
    const newest = byNew[0];
    if (newest && newest.at > lastAt && lastAt && B.safeImg(newest.photo)) { featId = newest.id; featIdx = 0; }
    /* the host can put any post up for a minute (Host > Bebbit > Show on wall) */
    const pin = (s.wall || {}).pin, pinned = pin && Date.now() - pin.at < 60000 && posts.find(p => p.id === pin.id);
    const pick = pinned || (featId && posts.find(p => p.id === featId)) || top[featIdx % Math.max(1, top.length)];
    const feat = $('#feat'), key = pick ? pick.id + ':' + B.nVotes(s, pick.id) + ':' + B.comments(s, pick.id).length : 'none';
    if (feat.dataset.key !== key) { feat.dataset.key = key; feat.innerHTML = feature(s, pick); }

    const ids = new Set(byNew.map(p => p.id));
    $('#stream').innerHTML = byNew.slice(0, 7).map(p => row(s, p, seenIds && !seenIds.has(p.id))).join('') || '<p class="wl-none">Nothing yet.</p>';
    seenIds = ids; lastAt = newest ? newest.at : lastAt || 1;

    /* the bottom line: tonight in numbers */
    const votes = posts.reduce((n, p) => n + B.ups(s, p.id) + B.downs(s, p.id), 0);
    const tagN = {}; posts.forEach(p => (p.tags || []).forEach(t => { tagN[t] = (tagN[t] || 0) + 1; }));
    const most = Object.entries(tagN).sort((a, b) => b[1] - a[1])[0], mostC = most && G.byId(most[0]);
    const best = posts.slice().sort((a, b) => B.nVotes(s, b.id) - B.nVotes(s, a.id))[0];
    $('#foot').innerHTML = [`<span><b>${posts.length}</b> posts tonight</span>`, `<span><b>${votes}</b> votes</span>`,
      mostC ? `<span>Most tagged: <b>${esc(mostC.name)}</b></span>` : '',
      best && B.nVotes(s, best.id) > 0 ? `<span>Top post: <b>${esc(name(best))}</b> (▲ ${B.nVotes(s, best.id)})</span>` : '',
      '<span class="wl-cta">Post from your phone: open <b>Bebbit</b></span>'].filter(Boolean).join('<i>·</i>').replace(/<i>·<\/i>(<span class="wl-cta">)/, '$1');
  }

  DB.on(render);
  setInterval(() => { featId = null; featIdx++; const f = $('#feat'); if (f) f.dataset.key = ''; render(); }, ROTATE);
  setInterval(render, 15000);   /* "2m ago" and the clock keep moving */
  addEventListener('keydown', e => { if (e.key === 'f' || e.key === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => { }); } });
})();
