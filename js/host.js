/* =====================================================================
   THE VANISHING HOUR — the host terminal.
   Everything in the game reports back here: the clock, cues, who is
   signed in, messages and the activity log. The main host sees all of
   it; a co-host sees only their own groups.

   Layout (Dec 19 redesign): a left rail with five areas (Run the night, Players,
   Worlds, Finale, System) and every section under its area, keys 1–9; on a phone
   a bottom bar of areas and a row of chips. A top bar that is always on screen
   (clock, phase, time left, pause, and the tools: Command, Message, Buzz, Undo).
   Ctrl+K opens the command bar. Press ? for every keyboard shortcut.
   ===================================================================== */
(function () {
  let ME = Session.host();
  /* "Stay signed in on this computer" (Dec 13): a fresh page (like the hourly casting check) opens straight
     into the terminal. Only on a computer where the host ticked the box; "Sign out" forgets it. */
  if (!ME) { try { const k = localStorage.getItem('vh:keephost'); if (k && G.hostByCode(k)) { Session.signIn(k); ME = Session.host(); } } catch (e) { } }
  let tab = 'now', filter = 'all', pq = '';
  const root = $('#root');
  document.body.classList.add('acon');   /* the console look (css/console.css), the sign-in screen included */
  const mark = '<svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true"><path d="M15 2 L28 15 L15 28 L2 15 Z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M15 8 L22 15 L15 22 L8 15 Z" fill="currentColor"/></svg>';
  const I = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const ICON = {
    tonight: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    watch: I('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
    people: I('<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><path d="M16 5.5a3 3 0 010 6M17.5 14.5c1.9.6 3 2.2 3.4 5"/>'),
    messages: I('<path d="M4 5h16v11H9.5L5 19.5V16H4z"/><path d="M8 9.5h8M8 12.5h5"/>'),
    fbi: I('<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>'),
    bebbit: I('<path d="M5 4h11a4 4 0 014 4v5a4 4 0 01-4 4H9l-4 3z"/>'),
    nightwire: I('<rect x="3" y="4.5" width="18" height="15" rx="1.5"/><path d="M7 10l3 2.5L7 15M12.5 15H17"/>'),
    rsvps: I('<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>'),
    vote: I('<path d="M5 20h14M7 20V9h10v11M9 9V5.5h6V9M10 13h4"/><path d="M12 3v2.5"/>'),
    games: I('<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>'),
    health: I('<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>'),
    setup: I('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2.5 12h3M18.5 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>')
  };

  /* ---------- sign-in ---------- */
  function login() {
    root.innerHTML = `<div class="ht-login"><div class="ht-grid" aria-hidden="true"></div><div class="ht-scan" aria-hidden="true"></div>
      <form class="ht-lcard" id="hl" autocomplete="off">
        <div class="ht-lbrand">${mark}<div><b>Ashgrove Console</b><small>${esc(CONFIG.TITLE)} · ${esc(CONFIG.EVENT)} · ${esc(CONFIG.SEASON)}</small></div></div>
        <div class="ht-boot mono" aria-hidden="true">
          <div style="--d:.2s"><span>story</span>${STORY.characters.length ? `${STORY.characters.length} players · ${STORY.phases.length} phases · ${STORY.clues.length} clues` : 'locked · opens with a host code'}</div>
          <div style="--d:.5s"><span>worlds</span>FBI Headquarters · Bebbit · Omnizon</div>
          <div style="--d:.8s"><span>link</span>${CONFIG.BACKEND === 'local' ? 'local test mode · this computer only' : 'online'}</div>
          <div style="--d:1.1s"><span>status</span>awaiting host code<i class="ht-caret"></i></div>
        </div>
        <div><label class="lbl" for="hc">Host code</label><input class="field mono" id="hc" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="XXXXXX-00"></div>
        <label class="check ht-keep"><input type="checkbox" id="hkeep"><span>Stay signed in on this computer <small>(only on your own computer: the hourly casting check needs it)</small></span></label>
        <button class="btn primary" type="submit">Open the terminal <kbd>Enter</kbd></button><div class="err" id="he" role="alert"></div><p class="ht-copy">${esc(COPYRIGHT)}</p></form></div>`;
    setTimeout(() => { const f = $('#hc'); if (f) f.focus(); }, 300);
    $('#hl').addEventListener('submit', e => {
      e.preventDefault();
      const v = $('#hc').value, no = msg => { $('#he').textContent = msg; const c = $('#hl'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); };
      if (!normCode(v)) return no('Enter your host code first.');
      /* checked against the locked story; a good host code reloads the page with the full story unlocked */
      Boot.tryCode(v).then(r => {
        if (!r || r.kind !== 'host') return no("That isn't a host code.");
        Boot.remember('host', v);
        try { if ($('#hkeep') && $('#hkeep').checked) localStorage.setItem('vh:keephost', normCode(v)); else localStorage.removeItem('vh:keephost'); } catch (e) { }
        if (Boot.locked) return location.reload();
        Session.signIn(v); ME = Session.host(); shell();
      }, () => no("That isn't a host code."));
    });
  }

  /* ---------- helpers ---------- */
  const scope = () => ME.groups || null;                       // null = sees everything
  const inScope = c => !scope() || scope().includes(c.group);
  const cast = () => STORY.characters.filter(inScope);
  const gcol = g => STORY.groups[g].color;
  const ago = (ts, now) => { const m = Math.floor((now - ts) / 60000); return m < 1 ? 'just now' : m + ' min ago'; };
  const cueId = (p, j) => p.id + '_' + j;
  const isLive = r => r.state === 'live' || r.state === 'paused';
  const clockNow = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  /* the main host gets every section; a co-host only what their own group needs to succeed */
  const tabList = () => [['tonight', 'Tonight'], ['watch', 'Watch'], ['people', scope() ? 'My team' : 'People'], ['messages', 'Messages'], ['fbi', 'FBI'], ['bebbit', 'Bebbit'], ['nightwire', 'Omnizon'], ['games', 'Games'], ['vote', 'Vote'], ['rsvps', 'RSVPs'], ['health', 'Health'], ['setup', 'Setup']]
    .filter(t => (ME.role === 'main' || !['setup', 'rsvps', 'bebbit', 'vote'].includes(t[0])) && (t[0] !== 'fbi' || !scope() || scope().includes('fbi')) && (t[0] !== 'nightwire' || !scope() || scope().includes('crew')));
  const panel = (title, aside, body, cls) => `<section class="card ${cls || ''}"><div class="card-h"><span>${title}</span>${aside ? `<span class="card-a">${aside}</span>` : ''}</div>${body}</section>`;


  /* ======================================================================
     THE CONSOLE (Dec 19, Jacob: "a total redesign: easy to navigate, as high quality as the other apps")
     Five places, each answering one question, plus Setup:
       Now        what's happening, what's next, what needs me
       People     everyone at the gala (tap a card for their full panel), and the guest list
       Messages   notes from players, sending now or later, everything sent
       Worlds     Bebbit, FBI, Omnizon and the games, with the host's powers on each
       Finale     the vote, the arrest and the reveal
     The show bar (part of the night, countdown, Pause / +5 / Next) stays on top everywhere.
     On a phone the places sit in a bottom bar, and the gold button opens search (the command bar).
     ====================================================================== */
  const TICON = { cmd: I('<path d="M5 7l5 5-5 5M12.5 18H19"/>'), pulse: I('<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'), undo: I('<path d="M9 6L4 11l5 5"/><path d="M4 11h10.5a5.5 5.5 0 010 11H11"/>') };
  const CI = {
    now: ICON.tonight, people: ICON.people, messages: ICON.messages, setup: ICON.setup, msg: ICON.messages, beb: ICON.bebbit, shield: ICON.fbi, game: ICON.games, sys: ICON.health,
    worlds: I('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.6 3.6 5.4 3.6 8.5s-1.2 5.9-3.6 8.5c-2.4-2.6-3.6-5.4-3.6-8.5s1.2-5.9 3.6-8.5z"/>'),
    finale: I('<path d="M6 4h12v4a6 6 0 01-12 0zM9 20h6M12 14v6"/>'),
    search: I('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>'),
    eye: I('<path d="M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c5 0 9 4.5 10 7-.4 1-1.3 2.5-2.7 3.8M6.5 6.6C4.4 7.9 2.8 10 2 12c1 2.5 5 7 10 7 1.8 0 3.5-.6 5-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
    pause: I('<path d="M9 5v14M15 5v14"/>'), play: I('<path d="M7 4.5l12 7.5-12 7.5z"/>'), next: I('<path d="M6 5l8 7-8 7M18 5v14"/>'), plus: I('<path d="M12 5v14M5 12h14"/>'),
    tv: I('<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20h8"/>'), bolt: I('<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>'),
    clock: I('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>'), money: I('<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/>'),
    note: I('<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4"/>'), warn: I('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>'), info: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.5"/>'),
    chat: I('<path d="M4 5h11v8H8l-4 3z"/><path d="M15 9h5v8l-3-2h-6v-2"/>'), ev: I('<circle cx="10.5" cy="10.5" r="5.5"/><path d="M20 20l-5.5-5.5"/>'), check: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>')
  };
  const MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 L22 12 L12 22 L2 12 Z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 7 L17 12 L12 17 L7 12 Z" fill="currentColor"/></svg>';

  /* ---------- where things live ---------- */
  const sub = { people: 'all', worlds: null, setup: null };
  function places() {
    const main = ME.role === 'main', sc = scope();
    const worlds = [['bebbit', 'Bebbit', main], ['fbi', 'FBI', !sc || sc.includes('fbi')], ['nightwire', 'Omnizon', !sc || sc.includes('crew')], ['games', 'Games', true]].filter(x => x[2]).map(x => [x[0], x[1]]);
    return [['now', 'Now', []], ['people', sc ? 'My team' : 'People', main ? [['all', 'Everyone'], ['guests', 'Guest list']] : []], ['messages', 'Messages', []], ['worlds', 'Worlds', worlds]].concat(main ? [['finale', 'Finale', []]] : []);
  }
  const setupSubs = () => ME.role === 'main' ? [['setup', 'The night'], ['health', 'Connections'], ['print', 'Printing']] : [['health', 'Connections']];
  const subsOf = t => t === 'setup' ? setupSubs() : ((places().find(p => p[0] === t) || [])[2] || []);
  const subOf = t => { const l = subsOf(t); if (!l.length) return ''; if (!l.some(x => x[0] === sub[t])) sub[t] = l[0][0]; return sub[t]; };
  const order = () => places().map(p => p[0]).concat('setup');
  /* the old section names (buttons inside panels, older links) still lead to the right place */
  const ALIAS = { tonight: ['now'], watch: ['people', 'all'], rsvps: ['people', 'guests'], bebbit: ['worlds', 'bebbit'], fbi: ['worlds', 'fbi'], nightwire: ['worlds', 'nightwire'], games: ['worlds', 'games'], vote: ['finale'], health: ['setup', 'health'], print: ['setup', 'print'] };

  /* ---------- the sidebar (computers) ---------- */
  const openNotes = s => Object.entries(s.asks || {}).filter(([, n]) => n && !n.done && n.from && G.touches([n.from], scope()));
  function side(s, r, now) {
    const hot = needItems(s, r, now).filter(x => !x.calm).length, notes = openNotes(s).length, sick = healthIssues(s, now);
    const here = cast().filter(c => !G.noshow(s, c.id)), on = here.filter(c => G.online(s, c.id, now)).length;
    const badge = { now: hot ? `<em class="hot">${hot}</em>` : '', people: `<em class="num">${on}/${here.length}</em>`, messages: notes ? `<em class="hot">${notes}</em>` : '' };
    return `<div class="ac-brand"><span class="ac-mark">${MARK}</span><div><b>Ashgrove Console</b><small>${esc(ME.label)}</small></div></div>
      <nav class="ac-nav" aria-label="Places">${places().map(([p, l]) => `<button data-tab="${p}" aria-current="${tab === p}">${CI[p]}<span>${esc(l)}</span>${badge[p] || ''}</button>`).join('')}</nav>
      <div class="ac-foot">
        <button class="ac-search" data-act="cmd">${CI.search}<span>Search or do anything</span><kbd>Ctrl K</kbd></button>
        <nav class="ac-nav ac-nav2"><button data-tab="setup" aria-current="${tab === 'setup'}">${CI.setup}<span>Setup</span>${sick ? `<em class="hot">${sick}</em>` : ''}</button><button data-act="privacy">${CI.eye}<span>Hide screen</span><kbd>P</kbd></button></nav>
        <div class="ac-me"><span class="ac-av">${esc(initials(ME.label))}</span><div><b>${esc(ME.label)}</b><small>${scope() ? 'Sees ' + scope().map(g => esc(STORY.groups[g].name)).join(', ') : 'Sees everything'}</small></div><button class="ac-out" data-act="signout">Sign out</button></div>
      </div>`;
  }
  /* ---------- the bottom bar (phones) ---------- */
  function bottom(s, r, now) {
    const hot = needItems(s, r, now).filter(x => !x.calm).length, notes = openNotes(s).length;
    const badge = { now: hot, messages: notes };
    return places().map(([p, l]) => `<button data-tab="${p}" aria-current="${tab === p}">${CI[p]}<span>${esc(l === 'My team' ? 'Team' : l)}</span>${badge[p] ? `<em>${badge[p]}</em>` : ''}</button>`).join('');
  }

  /* ---------- the show bar: always on top ---------- */
  function show(s, r, now) {
    const n = STORY.phases.length, main = ME.role === 'main', u = UNDO[UNDO.length - 1];
    const here = cast().filter(c => !G.noshow(s, c.id)), signed = here.filter(c => G.signedIn(s, c.id)).length;
    let label, name, count = '', small = '', ctl = '';
    if (r.state === 'before') {
      label = '<i class="ac-dot idle"></i>Standing by'; name = 'Ready when you are'; count = `${signed}<span>/${here.length}</span>`; small = 'players signed in';
      if (main) ctl = `<button class="ac-btn gold" data-act="start-ask">${CI.play}Start the night</button>`;
    } else if (r.state === 'over') { label = '<i class="ac-dot idle"></i>Finished'; name = 'That\'s the night'; }
    else {
      label = `<i class="ac-dot ${r.state}"></i>${r.state === 'paused' ? 'Paused' : 'Live'} · Part ${r.i + 1} of ${n}`; name = esc(r.phase.name);
      count = mmss(Math.max(0, r.remainGameMs)); small = `left in this part · ${hmm(r.nightMin)} into the night`;
      ctl = `<button class="ac-btn hide-sm" data-act="add5" title="Add 5 minutes (+)">${CI.plus}5 min</button>`
        + (r.state === 'paused' ? `<button class="ac-btn gold" data-act="resume" title="Resume (Space)">${CI.play}Resume</button>` : `<button class="ac-btn" data-act="pause" title="Pause (Space)">${CI.pause}Pause</button>`)
        + (main ? `<button class="ac-btn${r.state === 'paused' ? '' : ' gold'}" data-act="next" title="Next part (N)">${CI.next}Next part</button>` : '');
    }
    const hot = r.state === 'live' && r.remainGameMs < 60000;
    return `<div class="ac-show-in ${r.state}">
        <div class="ac-phase"><small>${label}${Clock.speed(s) > 1 ? ` <i class="ac-test">test ×${Clock.speed(s)}</i>` : ''}</small><b>${name}</b></div>
        <div class="ac-count${hot ? ' hot' : ''}">${count ? `<b class="num">${count}</b><small>${small}</small>` : ''}</div>
        <div class="ac-ctl">${ctl}</div>
        <div class="ac-mini">${u ? `<button class="ac-ib" data-act="undo" title="Undo: ${esc(u.label)} (Ctrl+Z)" aria-label="Undo">${TICON.undo}</button>` : ''}<button class="ac-ib sm-only" data-act="cmd" aria-label="Search or do anything">${CI.search}</button><button class="ac-ib sm-only" data-tab="setup" aria-label="Setup">${CI.setup}</button><button class="ac-ib" data-act="privacy" title="Hide the screen (P)" aria-label="Hide the screen">${CI.eye}</button></div>
      </div>${timeline(s, r)}`;
  }
  function timeline(s, r) {
    const main = ME.role === 'main';
    return `<div class="ac-tl">${STORY.phases.map((p, i) => {
      const st = r.state === 'over' || i < r.i ? 'done' : i === r.i ? 'cur' : '', f = i === r.i && isLive(r) ? Math.min(1, r.frac) : st === 'done' ? 1 : 0;
      return `<button class="ac-seg ${st}" style="flex:${Clock.mins(s, i)}" ${main ? `data-jump="${i}"` : 'disabled'} title="${esc(p.name)} · starts ${hmm(Clock.startOf(s, i))} · ${Clock.mins(s, i)} min${main ? ' · click to jump here' : ''}"><i style="width:${(f * 100).toFixed(1)}%"></i><span>${esc(p.short)}</span></button>`;
    }).join('')}</div>`;
  }

  /* ---------- page headers (every place but Now) ---------- */
  const SUBTITLE = {
    'people:all': (s, now) => { const here = cast().filter(c => !G.noshow(s, c.id)); return `${here.filter(c => G.online(s, c.id, now)).length} of ${here.length} on their phones right now. Tap anyone for their phone, their night and every lever.`; },
    'people:guests': () => 'Replies, casting and invitations. Nothing here is ever deleted.',
    'people:': (s, now) => { const here = cast().filter(c => !G.noshow(s, c.id)); return `${here.filter(c => G.online(s, c.id, now)).length} of ${here.length} on their phones right now.`; },
    'messages:': () => 'Notes from players, and everything you send to phones, now or later.',
    'worlds:bebbit': () => 'The gala\'s social feed. You see every post, including removed ones and who really posted.',
    'worlds:fbi': () => 'Every lookup, statement and clue the FBI has.',
    'worlds:nightwire': () => 'Every wallet, purchase, bid and burner message.',
    'worlds:games': () => 'The mini-games: open, close, solve or nudge them.',
    'finale:': () => 'The vote, the arrest and the reveal, in order.',
    'setup:setup': () => 'The clock, the length of each part, co-hosts and tools.',
    'setup:health': () => 'Every phone\'s connection, errors phones report, and every host action.',
    'setup:print': () => 'Printed evidence, posters, badges and the host books.'
  };
  function pageHead(s, now) {
    const t = tab, sb = subOf(t), title = t === 'setup' ? 'Setup' : (places().find(p => p[0] === t) || [, t])[1], subs = subsOf(t);
    const st = (SUBTITLE[t + ':' + sb] || SUBTITLE[t + ':'] || (() => ''))(s, now);
    return `<div class="ac-ph"><h1>${esc(title)}</h1>${st ? `<p>${esc(st)}</p>` : ''}${subs.length > 1 ? `<div class="ac-chips" role="tablist">${subs.map(([v, l]) => `<button role="tab" data-sub="${t}:${v}" aria-selected="${sb === v}">${esc(l)}</button>`).join('')}</div>` : ''}</div>`;
  }

  /* ---------- Now ---------- */
  const firstName = c => c.name.replace(/^Dr\.\s*/, '').split(' ')[0];
  const chipFor = t => {
    if (t === 'all') return '<span class="ac-chip"><i style="background:var(--gold)"></i>Everyone</span>';
    if (t.startsWith('g:')) { const g = STORY.groups[t.slice(2)]; return `<span class="ac-chip"><i style="background:${g ? g.color : '#999'}"></i>${esc(g ? g.name : t)}</span>`; }
    if (t.startsWith('door:')) return `<span class="ac-chip">${esc(Names.world(t.slice(5)))}</span>`;
    const c = G.byId(t); return c ? `<span class="ac-chip"><i style="background:${gcol(c.group)}"></i>${esc(firstName(c))}</span>` : '';
  };
  function heroBefore(s, now) {
    const here = cast().filter(c => !G.noshow(s, c.id)), signed = here.filter(c => G.signedIn(s, c.id)).length, main = ME.role === 'main';
    return `<section class="ac-card ac-hero"><small>Before the doors open</small><h2>${signed} of ${here.length} players are signed in</h2>
      <div class="ac-bar"><i style="width:${here.length ? (signed / here.length * 100).toFixed(0) : 0}%"></i></div>
      <p>When you start, the clock runs itself: parts change and cues reach phones on time. You can pause or add time whenever you need to.</p>
      ${main ? `<button class="ac-btn gold big" data-act="start-ask">${CI.play}Start the night</button>` : '<p class="ac-quiet">The main host starts the night.</p>'}</section>`;
  }
  const heroOver = () => `<section class="ac-card ac-hero"><small>Finished</small><h2>That's the night.</h2><p>Every part has run. The vote, the arrest and the reveal are in Finale.</p>${ME.role === 'main' ? `<button class="ac-btn gold big" data-tab="finale">${CI.finale}Go to Finale</button>` : ''}</section>`;
  function sayCard(s, p, label) {
    if (!p) return '';
    const todo = (p.todo || []).map((t, k) => { const id = p.id + '_' + k; return `<label class="ac-todo"><input type="checkbox" data-todo="${id}" ${s.todo && s.todo[id] ? 'checked' : ''}><span>${esc(t)}</span></label>`; }).join('');
    return `<section class="ac-card ac-say"><small>${label}</small><q>${esc(p.say || p.note || '')}</q>${p.say && p.note ? `<p>${esc(p.note)}</p>` : ''}${todo ? `<div class="ac-todos"><span>Before you move on</span>${todo}</div>` : ''}</section>`;
  }
  function comingUp(s, r) {
    if (r.state === 'over') return '';
    const i = r.state === 'before' ? 0 : r.i, p = STORY.phases[i]; if (!p) return '';
    const live = isLive(r), all = p.cues.map((c, j) => ({ c, j })).filter(x => G.touches(x.c.to, scope()));
    const sentN = all.filter(x => s.feed && s.feed[cueId(p, x.j)]).length;
    const up = all.filter(x => !(s.feed && s.feed[cueId(p, x.j)])).sort((a, b) => a.c.at - b.c.at);
    const rows = up.slice(0, 6).map(({ c, j }, k) => {
      const when = live ? `in ${mmss(Math.max(0, (c.at - r.elapsedMin) * 60000))}` : `+${c.at} min`;
      const who = [].concat(c.to || []).map(chipFor).join('') + (c.post ? `<span class="ac-chip beb">${CI.beb}Bebbit post as ${esc(Bebbit.shown(Bebbit.who(c.post.by)))}</span>` : '');
      const body = c.to ? `<b>${esc(c.title || '')}${c.title && !/[.!?]$/.test(c.title) ? '.' : ''}</b> ${esc(c.text || '')}` : `“${esc(c.post ? c.post.text : '')}”`;
      return `<div class="ac-cue${k === 0 && live ? ' next' : ''}"><div class="ac-when num">${when}<small>at ${hmm(Clock.startOf(s, i) + c.at)}</small></div>
        <div class="ac-cue-b"><div class="ac-who">${who}</div><p>${body}</p>${c.host ? `<p class="ac-hostnote">${CI.info}For you: ${esc(c.host)}</p>` : ''}</div>
        ${live ? `<button class="ac-btn sm${k === 0 ? '' : ' ghost'}" data-cue="${i}:${j}">Send now</button>` : ''}</div>`;
    });
    const nx = STORY.phases[i + 1];
    const then = live && nx ? `<div class="ac-then">${CI.next}<span>Then <b>${esc(nx.name)}</b> ${Clock.auto(s) ? 'starts by itself' : 'starts when you press Next'} in <b class="num">${mmss(Math.max(0, r.remainGameMs))}</b>.</span></div>` : '';
    return `<section class="ac-card"><header class="ac-ch"><h2>${r.state === 'before' ? 'First cues' : 'Coming up'}</h2><span>${sentN} of ${all.length} sent · phones get these by themselves</span></header>
      <div class="ac-cb">${rows.join('') || '<p class="ac-empty">Every cue in this part has gone out.</p>'}${up.length > 6 ? `<p class="ac-more">and ${up.length - 6} more in this part</p>` : ''}${then}</div></section>`;
  }
  const nf = { type: 'all' };
  const FT = [['all', 'All'], ['bebbit', 'Bebbit'], ['money', 'Money'], ['fbi', 'FBI'], ['messages', 'Messages'], ['games', 'Games']];
  const FIC = { messages: ['msg', 'var(--gold)'], bebbit: ['beb', 'var(--c-guest)'], money: ['money', 'var(--warn)'], chat: ['chat', 'var(--c-crew)'], fbi: ['shield', 'var(--c-fbi)'], games: ['game', 'var(--ok)'], evidence: ['ev', 'var(--c-blue)'], system: ['sys', 'var(--mute)'] };
  function feedCard(s) {
    const ids = new Set(cast().map(c => c.id));
    let items = stream(s).filter(x => !scope() || x.who.some(id => ids.has(id)));
    if (nf.type !== 'all') items = items.filter(x => x.type === nf.type);
    return `<section class="ac-card"><header class="ac-ch"><h2>Happening now</h2><div class="ac-tabs">${FT.map(([k, l]) => `<button data-nf="${k}" aria-pressed="${nf.type === k}">${l}</button>`).join('')}</div></header>
      <div class="ac-cb ac-feed">${items.slice(0, 14).map(x => { const [ic, colr] = FIC[x.type] || FIC.system; return `<div class="ac-ev"><time class="num">${esc(wallTime(x.at))}</time><span class="ac-k" style="--k:${colr}">${CI[ic] || CI.sys}</span><p>${esc(x.text)}</p></div>`; }).join('') || '<p class="ac-empty">Nothing yet. Everything players do shows up here as it happens.</p>'}</div></section>`;
  }
  function needsCard(s, r, now) {
    const items = needItems(s, r, now), notes = openNotes(s).sort((a, b) => b[1].at - a[1].at), hot = items.filter(x => !x.calm).length + notes.length;
    const rows = items.filter(x => !x.calm).map(x => `<div class="ac-need"><span class="ac-ni warn">${CI.warn}</span><div>${x.html}</div></div>`)
      .concat(notes.slice(0, 3).map(([k, n]) => { const c = G.byId(n.from); return `<div class="ac-need"><span class="ac-ni blue">${CI.note}</span><div><b>Note from ${esc(c ? c.name : n.from)}</b><p>“${esc(String(n.text).slice(0, 160))}”</p><button class="btn small" data-msg="${esc(n.from)}">Reply</button> <button class="btn small ghost" data-asknote="${esc(k)}">Done</button></div></div>`; }))
      .concat(notes.length > 3 ? [`<button class="ac-link" data-tab="messages">${notes.length - 3} more notes in Messages</button>`] : [])
      .concat(items.filter(x => x.calm).map(x => `<div class="ac-need calm"><span class="ac-ni">${CI.info}</span><div>${x.html}</div></div>`));
    return `<section class="ac-card ac-needs${hot ? ' hot' : ''}"><header class="ac-ch"><h2>Needs you</h2><span>${hot ? `<em class="ac-badge">${hot}</em>` : 'all clear'}</span></header>
      <div class="ac-cb">${rows.join('') || `<div class="ac-clear">${CI.check}<span>Nothing needs you right now.</span></div>`}</div></section>`;
  }
  function roomCard(s, now) {
    const here = cast().filter(c => !G.noshow(s, c.id)), on = here.filter(c => G.online(s, c.id, now)).length;
    const groups = Object.entries(STORY.groups).filter(([g]) => !scope() || scope().includes(g));
    return `<section class="ac-card"><header class="ac-ch"><h2>The room</h2><span>on their phones now</span></header><div class="ac-cb">
      <div class="ac-room"><b class="num">${on}</b><span>of ${here.length} here</span></div><div class="ac-bar ok"><i style="width:${here.length ? (on / here.length * 100).toFixed(0) : 0}%"></i></div>
      ${groups.map(([g, info]) => { const l = here.filter(c => c.group === g), o = l.filter(c => G.online(s, c.id, now)).length; return `<button class="ac-grp" data-tab="people" data-filter="${g}"><i style="background:${info.color}"></i><span>${esc(info.name)}</span><em class="num">${o}/${l.length}</em></button>`; }).join('')}</div></section>`;
  }
  function quickCard() {
    const main = ME.role === 'main', q = (attr, ic, cls, b, sm) => `<button class="ac-qa ${cls}" ${attr}>${CI[ic]}<span><b>${b}</b><small>${sm}</small></span></button>`;
    return `<section class="ac-card"><header class="ac-ch"><h2>Quick actions</h2></header><div class="ac-cb ac-quick">
      ${main ? q('data-act="pulse"', 'bolt', 'buzz', 'Buzz every phone', 'Flash and buzz now') : ''}${q('data-act="qmsg"', 'msg', 'msg', 'Message', 'Anyone or a group')}
      ${q('data-act="sched"', 'clock', 'later', 'Send later', 'At a set time')}${main ? q('data-act="wall"', 'beb', 'wall', 'Bebbit wall', 'For the projector') + q('data-act="bigscreen"', 'tv', 'big', 'Big screen', 'The vote and reveal') : ''}
      ${q('data-act="cmd"', 'search', 'cmd', 'Anything else', 'Search, Ctrl K')}</div></section>`;
  }

  /* ---------- People: everyone as cards ---------- */
  function peopleGrid(s, now) {
    const q = pq.trim().toLowerCase(), all = stream(s);
    const list = cast().filter(c => (filter === 'all' || c.group === filter) && (!q || [c.name, c.role, c.code, c.alias || ''].join(' ').toLowerCase().includes(q)));
    const last = id => all.find(x => x.who.includes(id));
    return `<div class="ac-people">${list.map(c => {
      const o = G.online(s, c.id, now), p = G.signedIn(s, c.id), w = NW.walletOf(c), l = last(c.id), fz = w && NW.frozen(s, w), ns = G.noshow(s, c.id);
      const flags = [c.key ? '<i class="key">Key</i>' : '', ns ? '<i>No-show</i>' : '', NW.isOut(s, c.id) ? '<i class="bad">Thrown out</i>' : '', fz ? '<i class="bad">Frozen</i>' : '', s.fbi && s.fbi.detained && s.fbi.detained[c.id] ? '<i class="bad">Detained</i>' : ''].join('');
      return `<button class="ac-pc${W.id === c.id ? ' on' : ''}${ns ? ' gone' : ''}" data-watch="${c.id}" style="--g:${gcol(c.group)}">
        <span class="ac-pc-top"><span class="ac-pav">${esc(initials(c.name))}<i class="${o ? 'on' : p ? 'off' : ''}"></i></span><span class="ac-pc-n"><b>${esc(c.name)}</b><small>${esc(c.role)}</small></span></span>
        <span class="ac-pc-meta"><span class="ac-pc-g">${esc(STORY.groups[c.group].name)}</span>${w ? `<span class="num">${NW.money(NW.balance(s, w))}</span>` : ''}</span>
        <span class="ac-pc-last">${l ? esc(l.text) : o ? 'On their phone' : p ? 'Signed in earlier' : 'Not signed in yet'}</span>${flags ? `<span class="ac-flags">${flags}</span>` : ''}</button>`;
    }).join('') || '<p class="ac-empty">Nobody matches.</p>'}</div>`;
  }

  /* ---------- toasts: a short note after every action ---------- */
  function toast(text, kind) {
    const el = $('#toast'); if (!el) return;
    el.innerHTML = `<i></i>${esc(text)}`; el.className = 'ht-toast on ' + (kind || '');
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.className = 'ht-toast ' + (kind || ''); }, 2400);
  }

  /* ---------- Tonight ---------- */
  function track(s, r) {
    const n = STORY.phases.length;
    return `<div class="ht-track" style="grid-template-columns:${STORY.phases.map(p => `minmax(64px,${Clock.mins(s, STORY.phases.indexOf(p))}fr)`).join(' ')}">` + STORY.phases.map((p, i) => {
      const cls = r.i > i || r.state === 'over' ? 'done' : r.i === i && isLive(r) ? 'now' : '';
      return `<button class="seg ${cls}" ${ME.role === 'main' ? `data-jump="${i}"` : 'disabled'} title="${esc(p.name)} · starts ${hmm(Clock.startOf(s, i))} · ${Clock.mins(s, i)} min${ME.role === 'main' ? ' · click to jump here' : ''}">
        <span class="b">${r.i === i && isLive(r) ? `<i style="width:${(r.frac * 100).toFixed(1)}%"></i>` : ''}</span>
        <span class="l"><b>${String(i + 1).padStart(2, '0')}</b> ${esc(p.short)}</span><span class="m mono">${hmm(Clock.startOf(s, i))}</span></button>`;
    }).join('') + `</div>`;
  }

  function nextCue(s, r) {
    if (!isLive(r)) return null;
    const p = r.phase;
    const list = p.cues.map((c, j) => ({ c, j })).filter(x => G.touches(x.c.to, scope()) && !(s.feed && s.feed[cueId(p, x.j)]));
    return list.length ? Object.assign(list[0], { due: (list[0].c.at - r.elapsedMin) * 60000 }) : null;
  }

  function deck(s, r) {
    const C = 2 * Math.PI * 76, ring = (frac, big, small, cls) => `<div class="ht-ring ${cls || ''}"><svg viewBox="0 0 176 176" aria-hidden="true"><circle class="trk" cx="88" cy="88" r="76"/><circle class="tick" cx="88" cy="88" r="84"/>${frac !== null ? `<circle class="val" cx="88" cy="88" r="76" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - frac)).toFixed(1)}"/>` : ''}</svg><div><b class="mono">${big}</b><small>${small}</small></div></div>`;
    if (!isLive(r)) {
      const signed = cast().filter(c => G.signedIn(s, c.id)).length;
      return `<section class="card deck ${r.state}"><div class="deck-l">
        <div class="deck-meta mono">${r.state === 'over' ? 'Finished' : 'Pre-show'} · ${STORY.phases.length} phases · ${hmm(Clock.startOf(s, STORY.phases.length))} planned</div>
        <h2 class="deck-t">${r.state === 'over' ? 'The night is over' : 'Ready when you are'}</h2>
        <p class="deck-n">${r.state === 'over' ? 'Every phase has run. You can restart from any phase in Setup.' : `${signed} of ${cast().length} players have signed in. When you start, the clock runs by itself: phases change and cues go to phones on time. You can pause or add time whenever you need to.`}</p>
        ${r.state === 'before' ? `<div class="deck-lbl">Opening</div><div class="say"><q>${esc(STORY.phases[0].say || STORY.phases[0].note)}</q></div>` : ''}
        </div><div class="deck-r">${ring(r.state === 'over' ? 1 : null, hmm(Clock.startOf(s, STORY.phases.length)), 'planned length')}
        ${ME.role === 'main' && r.state === 'before' ? '<button class="btn primary big" data-act="start">Start the night <kbd>Space</kbd></button>' : ''}</div></section>`;
    }
    const p = r.phase, next = STORY.phases[r.i + 1], nc = nextCue(s, r);
    const todos = p.todo || [], doneN = todos.filter((t, k) => s.todo && s.todo[p.id + '_' + k]).length;
    const todo = todos.map((t, k) => { const id = p.id + '_' + k; return `<label class="check"><input type="checkbox" data-todo="${id}" ${s.todo && s.todo[id] ? 'checked' : ''}><span>${esc(t)}</span></label>`; }).join('');
    return `<section class="card deck ${r.state}"><div class="deck-l">
      <div class="deck-meta mono">Phase ${String(r.i + 1).padStart(2, '0')} of ${STORY.phases.length} · ${Clock.mins(s, r.i)} min phase · ${Math.floor(r.elapsedMin)} min in · ${hmm(r.nightMin)} into the night</div>
      <h2 class="deck-t">${esc(p.name)}</h2>
      <p class="deck-n">${esc(p.note)}</p>
      ${nc ? `<div class="deck-next"><span class="deck-lbl">Next cue</span><b class="mono">${nc.due > 0 ? 'in ' + mmss(nc.due) : 'sending…'}</b><span class="deck-next-t">${esc(nc.c.to ? G.toLabel(nc.c.to) : 'Bebbit')} · ${esc(nc.c.title || (nc.c.post ? 'Planted post' : nc.c.text))}</span><button class="btn small" data-cue="${r.i}:${nc.j}">Send now</button></div>` : ''}
      ${todo ? `<div class="deck-todo"><div class="deck-lbl">Your checklist <span class="mono">${doneN}/${todos.length}</span></div>${todo}</div>` : ''}
      ${p.say ? `<div class="say"><div class="deck-lbl">Read aloud</div><q>${esc(p.say)}</q></div>` : ''}
      </div><div class="deck-r">
      <div class="deck-lbl c">${next ? 'Until ' + esc(next.name) : 'Until the end of the night'}</div>
      ${ring(r.frac, mmss(r.remainGameMs), r.state === 'paused' ? 'paused' : 'left in phase', r.state === 'paused' ? 'paused' : r.remainGameMs < 60000 ? 'hot' : '')}
      ${r.state === 'paused' ? '<button class="btn primary big pulse" data-act="resume">Resume <kbd>Space</kbd></button>' : '<button class="btn primary big" data-act="pause">Pause <kbd>Space</kbd></button>'}
      <div class="two"><button class="btn" data-act="sub1">−1 min <kbd>−</kbd></button><button class="btn" data-act="add5">+5 min <kbd>+</kbd></button></div>
      ${ME.role === 'main' ? `<div class="two"><button class="btn ghost" data-act="back">◂ Back <kbd>B</kbd></button><button class="btn ghost" data-act="next">Next ▸ <kbd>N</kbd></button></div>` : ''}
      <div class="two"><button class="btn" data-act="pulse" title="Every phone in the room flashes and buzzes at once">Buzz every phone</button><a class="btn ghost" href="wall.html" target="_blank" rel="noopener" title="The live Bebbit feed, for a projector">Bebbit wall ↗</a></div>
      </div></section>`;
  }

  function cueRows(s, r, i, live) {
    const p = STORY.phases[i]; if (!p) return '';
    const nc = live ? nextCue(s, r) : null;
    return p.cues.map((c, j) => ({ c, j })).filter(x => G.touches(x.c.to, scope())).map(({ c, j }) => {
      const sent = s.feed && s.feed[cueId(p, j)];
      const due = live ? (c.at - r.elapsedMin) * 60000 : null;
      const isNext = nc && nc.j === j && i === r.i;
      const status = sent ? `<span class="chip ok">sent ${esc(wallTime(sent.at))}</span>` : live ? `<span class="mono due">in ${mmss(Math.max(0, due))}</span><button class="btn small" data-cue="${i}:${j}">Send now</button>` : '';
      const who = [c.to ? G.toLabel(c.to) : '', c.post ? 'Bebbit' : ''].filter(Boolean).join(' + ');
      const plant = c.post ? `<small>Posts on Bebbit as ${esc(Bebbit.shown(Bebbit.who(c.post.by)))}: "${esc(c.post.text)}"</small>` : '';
      return `<div class="cue ${sent ? 'sent' : ''}${isNext ? ' next' : ''}"><span class="t mono">${hmm(Clock.startOf(s, i) + c.at)}</span><span class="who">${esc(who)}</span><span class="txt">${c.to ? `<b>${esc(c.title || '')}</b> ${esc(c.text)}` : '<b>Planted post</b>'}${plant}${c.host ? `<small class="hostnote">Host: ${esc(c.host)}</small>` : ''}</span><span class="st">${status}</span></div>`;
    }).join('');
  }

  function cuesCard(s, r) {
    if (r.state === 'over') return '';
    const i = Math.max(0, r.i), live = isLive(r), p = STORY.phases[i];
    const mine = p.cues.filter(c => G.touches(c.to, scope())), sentN = p.cues.filter((c, j) => G.touches(c.to, scope()) && s.feed && s.feed[cueId(p, j)]).length;
    const now = cueRows(s, r, i, live), nx = STORY.phases[i + 1];
    return panel(live ? 'Cue queue' : 'First cues', `<span class="mono">${sentN}/${mine.length} sent</span> · cues send themselves`, now || '<div class="empty">No cues in this phase.</div>', 'cues')
      + (live && nx ? panel(`Up next · ${esc(nx.name)}`, `<span class="mono">${hmm(Clock.startOf(s, i + 1))} · ${Clock.mins(s, i + 1)} min</span>`, `<p class="deck-n" style="margin-bottom:8px">${esc(nx.note)}</p>${cueRows(s, r, i + 1, false)}`, 'cues later') : '');
  }

  function evidence(s) {
    if (scope()) return '';
    const found = n => s.clues && s.clues[n];
    const nf = STORY.clues.filter(c => found(c[0])).length;
    return panel(`Evidence board`, `<span class="mono">${nf}/${STORY.clues.length}</span> found · click to mark`,
      `<div class="ev-bar"><i style="width:${(nf / STORY.clues.length * 100).toFixed(0)}%"></i></div>
      <div class="tiles">${STORY.clues.map(c => `<button class="tile ${found(c[0]) ? 'found' : ''}" data-clue="${c[0]}" aria-pressed="${!!found(c[0])}"><b>${c[0]}</b><span>${esc(c[1])}</span></button>`).join('')}</div>
      <div class="deck-lbl" style="margin:14px 0 8px">Red herrings</div>
      <div class="filters">${STORY.herrings.map(c => `<button class="btn small herring ${found(c[0]) ? 'on' : ''}" data-clue="${c[0]}" aria-pressed="${!!found(c[0])}">${c[0]} · ${esc(c[1])}</button>`).join('')}</div>`);
  }

  function groupCards(s, now) {
    return panel('Groups', 'connected now', `<div class="grps">` + Object.entries(STORY.groups).filter(([g]) => !scope() || scope().includes(g)).map(([g, info]) => {
      const list = STORY.characters.filter(c => c.group === g && !G.noshow(s, c.id)), on = list.filter(c => G.online(s, c.id, now)).length;
      return `<button class="grp" data-tab="people" data-filter="${g}" style="--g:${info.color}"><span class="dot"></span><span class="n">${esc(info.name)}</span><span class="w">${esc(Names.world(info.door))}</span><span class="c mono">${on}/${list.length}</span><span class="bar"><i style="width:${list.length ? on / list.length * 100 : 0}%"></i></span></button>`;
    }).join('') + `</div>`);
  }

  function needItems(s, r, now) {
    const out = [];
    const gone = cast().filter(c => G.noshow(s, c.id));
    if (r.state === 'paused') out.push({ html: `<b>The clock is paused</b><p>Nothing moves until you resume. Players see "paused" on their phones.</p><button class="btn small primary" data-act="resume">Resume</button>` });
    if (isLive(r)) {
      const missing = cast().filter(c => c.key && !G.noshow(s, c.id) && !G.online(s, c.id, now));
      if (missing.length) out.push({ html: `<b>${missing.length} key ${missing.length === 1 ? 'player is' : 'players are'} not connected</b><p>${missing.map(c => esc(c.name)).join(', ')}. Check their phones, or mark a no-show in People.</p><button class="btn small" data-tab="people">Open People</button>` });
      if (r.remainGameMs < 60000 && r.state === 'live') out.push({ html: `<b>Less than a minute left in this phase</b><p>${Clock.auto(s) ? 'The next phase starts by itself.' : 'Auto-advance is off. Press N to move on.'} Need longer? Press + for five more minutes.</p>` });
    }
    if (gone.length) out.push({ calm: true, html: `<b>${gone.length} marked no-show</b><p>${gone.map(c => esc(c.name)).join(', ')}. They're hidden from Who's Who.</p>` });
    if (r.state === 'before') { const n = cast().filter(c => G.signedIn(s, c.id)).length; out.push({ calm: true, html: `<b>${n} of ${cast().length} signed in</b><p>Players sign in at their door with their code word. Everyone's code is in People.</p>` }); }
    return out;
  }
  function needs(s, r, now) {
    const out = needItems(s, r, now), hot = out.filter(x => !x.calm).length;
    return panel('Needs you', hot ? `<span class="chip warn">${hot}</span>` : '<span class="chip ok">all clear</span>', out.map(x => `<div class="need ${x.calm ? 'calm' : ''}">${x.html}</div>`).join('') || '<div class="empty">Nothing needs you right now.</div>', 'needs' + (hot ? ' hot' : ''));
  }

  function quickMsg() {
    const groups = Object.keys(STORY.groups).filter(g => !scope() || scope().includes(g));
    return panel('Quick message', '<kbd>M</kbd> to type here', `<form id="qf" class="qf">
      <select class="field" id="qto" aria-label="Send to">${scope() ? '' : '<option value="all">Everyone</option>'}${groups.map(g => `<option value="g:${g}">${esc(STORY.groups[g].name)} (group)</option>`).join('')}${cast().slice().sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name))).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>
      <div class="qrow"><input class="field" id="qtx" placeholder="Type, then press Enter" aria-label="Message" autocomplete="off"><button class="btn primary" type="submit">Send</button></div></form>`, 'qm');
  }

  function systems(s, now) {
    const on = d => STORY.characters.filter(c => G.door(c) === d && G.online(s, c.id, now)).length;
    const rows = [
      ['fbi', 'FBI Headquarters', `<div class="ic ic-fbi">★</div>`],
      ['bebbit', 'Bebbit', `<div class="ic ic-beb">b</div>`],
      ['nightwire', 'Omnizon', `<div class="ic ic-nw mono">oz</div>`]
    ].filter(x => !scope() || STORY.characters.some(c => inScope(c) && G.door(c) === x[0]));
    return panel('Systems', '', rows.map(x => `<div class="sys">${x[2]}<div style="flex:1;min-width:0"><b>${x[1]} <span class="dot on"></span></b><small>${on(x[0])} connected · ${x[0] === 'bebbit' ? Bebbit.list(s).filter(p => !p.deleted).length + ' live posts' : x[0] === 'nightwire' ? NW.money(NW.balance(s, 'crew')) + ' in the crew wallet' + (s.nw && s.nw.sale && s.nw.sale.sold ? ' · SOLD' : '') : FBI.leftN(s) + '/' + FBI.total(s) + ' lookups left · ' + Object.values((s.fbi && s.fbi.statements) || {}).filter(z => !z.withdrawn).length + ' statements'}</small></div><button class="btn small ghost" data-tab="${x[0]}">Open</button></div>`).join(''), 'systems');
  }

  function activity(s) {
    const rows = Object.values(s.log || {}).sort((a, b) => b.at - a.at).slice(0, 18);
    return panel('Live log', `<span class="mono">${Object.keys(s.log || {}).length} events</span>`, `<div class="log mono">${rows.map(l => `<div class="ln t-${esc(l.tag)}"><span class="t">${esc(new Date(l.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }))}</span><span class="g">${esc(l.tag)}</span><span class="x">${esc(l.text)}</span></div>`).join('') || '<div class="empty">Nothing yet.</div>'}</div>`, 'logp');
  }

  /* ---------- People ---------- */
  function peopleHead(s, now) {
    const groups = Object.keys(STORY.groups).filter(g => !scope() || scope().includes(g));
    const fb = (id, label, col) => `<button class="btn small ghost seg-btn" data-filter="${id}" aria-pressed="${filter === id}"${col ? ` style="--g:${col}"` : ''}>${col ? '<span class="dot"></span>' : ''}${label}</button>`;
    return `<div class="pp-head"><div class="pp-search">${I('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>')}<input class="field" id="pq" placeholder="Search name, role or code word" value="${esc(pq)}" autocomplete="off" aria-label="Search the cast"><kbd>/</kbd></div>
      <div class="filters">${fb('all', 'Everyone')}${groups.map(g => fb(g, esc(STORY.groups[g].name), gcol(g))).join('')}</div></div>`;
  }
  function people(s, now) {
    const q = pq.trim().toLowerCase();
    const list = cast().filter(c => (filter === 'all' || c.group === filter) && (!q || [c.name, c.role, c.code, c.alias || ''].join(' ').toLowerCase().includes(q)));
    const on = list.filter(c => G.online(s, c.id, now)).length;
    return panel(`The cast · ${list.length}`, `<span class="mono">${on}</span> connected`, `<div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>Name</th><th>Who they are</th><th>Group</th><th>Code word</th><th>NightBank</th><th>Last seen</th><th></th></tr></thead><tbody>
      ${list.map(c => { const p = G.signedIn(s, c.id), ns = G.noshow(s, c.id), o = G.online(s, c.id, now); return `<tr class="${ns ? 'gone' : ''}" style="--g:${gcol(c.group)}">
        <td class="stripe"><span class="dot ${o ? 'on' : ''}" title="${o ? 'Connected' : 'Not connected'}"></span></td>
        <td><div class="nm"><span class="ht-av sm">${esc(initials(c.name))}</span><b>${esc(c.name)}</b>${Pron.tag(c.id, s)}${c.key ? ' <span class="chip key" title="The night needs this player">key</span>' : ''}</div></td>
        <td class="mute">${esc(c.role)}</td>
        <td><span class="chip grpchip">${esc(STORY.groups[c.group].name)}</span></td>
        <td class="mono code">${esc(c.code)}</td>
        <td>${(() => { const w = NW.walletOf(c); return w ? `<button class="money-cell" data-nwgrant="${w}" title="Add or take money: ${esc(NW.wname(w))}"><span class="mono">${NW.money(NW.balance(s, w))}</span>${NW.wallets()[w].personal ? '' : `<small>${esc(NW.wname(w))}</small>`}<i>±</i></button>` : '<span class="mute">none</span>'; })()}</td>
        <td class="mute">${ns ? 'No-show' : p ? (o ? '<span class="live-t">online</span>' : ago(p.seen, now)) : 'Never'}${s.fbi && s.fbi.detained && s.fbi.detained[c.id] ? ' <span class="chip bad">detained</span>' : ''}${NW.isOut(s, c.id) ? ' <span class="chip bad">thrown out</span>' : ''}</td>
        <td><div class="acts"><button class="btn small primary" data-watch="${c.id}">Watch</button><a class="btn small" href="app.html?as=${encodeURIComponent(c.code)}" target="_blank" rel="noopener">Open as</a><button class="btn small" data-msg="${c.id}">Message</button><button class="btn small ghost" data-noshow="${c.id}">${ns ? 'Undo no-show' : 'No-show'}</button><button class="btn small ${NW.isOut(s, c.id) ? '' : 'ghost'}" data-out="${c.id}" title="Thrown out: no vote at the end, and no money moves">${NW.isOut(s, c.id) ? 'Let back in' : 'Throw out'}</button></div></td></tr>`; }).join('') || '<tr><td colspan="8" class="empty">Nobody matches.</td></tr>'}
      </tbody></table></div>`);
  }

  /* ---------- Watch: every player, everything they do, and a live view of their phone ----------
     The main host sees everyone and every system. A co-host sees only their own groups. */
  const W = { id: null, q: '', type: 'all', locked: true };
  const nm = id => (G.byId(id) || {}).name || id;
  const first = id => nm(id).split(' ')[0];
  const secs = ts => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const members = w => { try { return NW.membersOf(w) || []; } catch (e) { return []; } };
  const TYPES = [['all', 'Everything'], ['messages', 'Messages'], ['bebbit', 'Bebbit'], ['money', 'Money'], ['chat', 'Crew chat'], ['fbi', 'FBI'], ['games', 'Games'], ['evidence', 'Evidence'], ['system', 'System']];
  const TLABEL = { messages: 'message', bebbit: 'bebbit', money: 'money', chat: 'crew chat', fbi: 'fbi', games: 'game', evidence: 'evidence', system: 'system' };
  /** Everything that has happened tonight, newest first. who = the characters it involves. */
  function stream(s) {
    const out = [], push = (at, type, text, who) => { if (at) out.push({ at, type, text, who: [].concat(who || []).filter(Boolean) }); };
    const named = t => STORY.characters.filter(c => t && t.includes(c.name)).map(c => c.id);
    Object.values(s.log || {}).filter(l => !/^Planted post as /.test(l.text || '')).forEach(l => push(l.at, l.tag === 'game' ? 'games' : l.tag === 'fbi' ? 'fbi' : 'system', l.text, named(l.text)));
    Object.values(s.feed || {}).filter(f => f.kind === 'msg').forEach(f => push(f.at, 'messages', `To ${G.toLabel(f.to)}: ${f.title ? f.title + ' · ' : ''}${f.text}`, [].concat(f.to || []).filter(t => G.byId(t))));
    if (typeof Bebbit !== 'undefined') Bebbit.list(s).forEach(p => { const a = Bebbit.who(p.by), r = Bebbit.who(p.real); push(p.at, 'bebbit', `${Bebbit.shown(a)}${p.hacked ? ' (really ' + r.name + ')' : ''}: ${p.text || '[photo]'}${p.deleted ? ' · removed' : ''}`, [p.by, p.real].filter(id => G.byId(id))); });
    if (typeof NW !== 'undefined') NW.txs(s).forEach(t => push(t.at, 'money', `${NW.wname(t.from)} → ${NW.wname(t.to)} · ${NW.money(t.amt)}${t.memo ? ' · ' + t.memo : ''}`, [t.by].concat(members(t.from), members(t.to)).filter(id => G.byId(id))));
    Object.values((s.nw && s.nw.chat) || {}).forEach(m => push(m.at, 'chat', `${first(m.by)}: ${m.text}`, [m.by]));
    if (typeof FBI !== 'undefined') FBI.lookups(s).forEach(l => push(l.at, 'fbi', `${FBI.first(l.by)} looked up "${l.q}"${l.rec ? ' → ' + FBI.rec(l.rec).title : ''}`, [l.by]));
    Object.values((s.fbi && s.fbi.statements) || {}).forEach(x => push(x.at, 'fbi', `Statement from ${nm(x.subject)}, logged by ${first(x.by)}: "${x.text}"${x.withdrawn ? ' · withdrawn' : ''}`, [x.subject, x.by]));
    Object.entries(s.ev || {}).forEach(([code, x]) => { const e = (STORY.evidence || []).find(z => z.code === code); push(x.at, 'evidence', `${x.by && G.byId(x.by) ? first(x.by) : 'Someone'} scanned ${e ? e.title : code}`, [x.by]); });
    return out.sort((a, b) => b.at - a.at);
  }
  const lnRow = x => `<div class="ln t-${x.type}"><span class="t">${esc(secs(x.at))}</span><span class="g">${TLABEL[x.type] || x.type}</span><span class="x">${esc(x.text)}</span></div>`;
  function watchHead() {
    return `<div class="pp-head"><div class="pp-search">${I('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>')}<input class="field" id="wq" placeholder="Find a player" value="${esc(W.q)}" autocomplete="off" aria-label="Find a player"></div>
      <span class="mute" style="font-size:12.5px">Click anyone to watch their phone live and see everything they've done.</span></div>`;
  }
  function watchGrid(s, now) {
    const q = W.q.trim().toLowerCase(), all = stream(s);
    const list = cast().filter(c => !q || [c.name, c.role, c.code].join(' ').toLowerCase().includes(q));
    const last = id => all.find(x => x.who.includes(id));
    return panel(`Players · ${list.length}`, `<span class="mono">${list.filter(c => G.online(s, c.id, now)).length}</span> on their phones`, `<div class="wt-grid">${list.map(c => {
      const o = G.online(s, c.id, now), w = NW.walletOf(c), l = last(c.id), fz = w && NW.frozen(s, w);
      const flags = [c.key ? '<i class="f key">key</i>' : '', G.noshow(s, c.id) ? '<i class="f">no-show</i>' : '', NW.isOut(s, c.id) ? '<i class="f bad">thrown out</i>' : '', fz ? '<i class="f bad">frozen</i>' : '', s.fbi && s.fbi.detained && s.fbi.detained[c.id] ? '<i class="f bad">detained</i>' : ''].join('');
      return `<button class="wt-card ${W.id === c.id ? 'on' : ''} ${G.noshow(s, c.id) ? 'gone' : ''}" data-watch="${c.id}" style="--g:${gcol(c.group)}">
        <span class="wt-top"><span class="wt-av">${esc(initials(c.name))}<i class="${o ? 'on' : ''}"></i></span><span class="wt-nm"><b>${esc(c.name)}</b><small>${esc(c.role)}</small></span>${w ? `<span class="wt-money mono">${NW.money(NW.balance(s, w))}</span>` : ''}</span>
        <span class="wt-last">${l ? `<em>${esc(ago(l.at, now))}</em> ${esc(l.text)}` : '<em>Quiet so far</em>'}</span>${flags ? `<span class="wt-flags">${flags}</span>` : ''}</button>`;
    }).join('') || '<div class="empty">Nobody matches.</div>'}</div>`, 'wt-panel');
  }
  function streamPanel(s) {
    const ids = new Set(cast().map(c => c.id));
    let items = stream(s).filter(x => !scope() || x.who.some(id => ids.has(id)));
    const n = items.length;
    if (W.type !== 'all') items = items.filter(x => x.type === W.type);
    return panel(`Everything happening · ${n}`, scope() ? 'your groups only' : 'every system, live', `<div class="filters wt-types">${TYPES.map(([k, l]) => `<button class="btn small ghost seg-btn" data-wtype="${k}" aria-pressed="${W.type === k}">${l}</button>`).join('')}</div>
      <div class="log wt-log">${items.slice(0, 200).map(lnRow).join('') || '<div class="empty">Nothing yet.</div>'}</div>`, 'wt-stream');
  }
  /* the drawer: one player, their phone, their timeline, and the levers */
  function drawerHead(s, now) {
    const c = G.byId(W.id); if (!c) return '';
    const o = G.online(s, c.id, now), p = G.signedIn(s, c.id), w = NW.walletOf(c), fz = w && NW.frozen(s, w), main = ME.role === 'main';
    return `<div class="wd-h" style="--g:${gcol(c.group)}"><span class="wt-av big">${esc(initials(c.name))}<i class="${o ? 'on' : ''}"></i></span>
      <div class="wd-id"><b>${esc(c.name)}</b><small>${esc(c.role)} · <span class="grpc">${esc(STORY.groups[c.group].name)}</span> · <span class="mono code">${esc(c.code)}</span></small>
        <small>${o ? '<span class="live-t">On their phone now</span>' : p ? 'Last seen ' + esc(ago(p.seen, now)) : 'Never signed in'}${w ? ` · NightBank <b class="mono">${NW.money(NW.balance(s, w))}</b>${fz ? ' <span class="chip bad">frozen</span>' : ''}` : ''}</small></div>
      <button class="btn small ghost wd-x" data-act="wclose" aria-label="Close">✕</button></div>
      <div class="wd-acts"><button class="btn small primary" data-wmsg="${c.id}">Message</button><a class="btn small" href="app.html?as=${encodeURIComponent(c.code)}" target="_blank" rel="noopener">Open as them</a>
        ${main ? `<button class="btn small" data-wpost="${c.id}">Post on Bebbit as them</button>${w ? `<button class="btn small" data-nwgrant="${w}">± Money</button><button class="btn small ${fz ? '' : 'ghost'}" data-nwfreeze="${w}">${fz ? 'Unfreeze' : 'Freeze account'}</button>` : ''}<button class="btn small ghost" data-noshow="${c.id}">${G.noshow(s, c.id) ? 'Undo no-show' : 'No-show'}</button><button class="btn small ${NW.isOut(s, c.id) ? '' : 'ghost'}" data-out="${c.id}">${NW.isOut(s, c.id) ? 'Let back in' : 'Throw out'}</button>` : ''}</div>`;
  }
  function drawerSide(s) {
    const c = G.byId(W.id); if (!c) return '';
    const mine = stream(s).filter(x => x.who.includes(c.id));
    const solved = Object.values(s.mg || {}).filter(m => m.solved && m.solved.by === c.id).length, scans = Object.values(s.ev || {}).filter(x => x.by === c.id).length;
    const posts = typeof Bebbit !== 'undefined' ? Bebbit.list(s).filter(p => p.real === c.id || p.by === c.id).length : 0;
    return `<div class="stats wd-stats">${stat(mine.length, 'things done')}${stat(posts, 'Bebbit posts')}${stat(solved, 'games solved')}${stat(scans, 'evidence scanned')}</div>
      <div class="deck-lbl" style="margin:14px 0 6px">Everything ${esc(first(c.id))} has done</div><div class="log wd-log">${mine.map(lnRow).join('') || '<div class="empty">Nothing yet.</div>'}</div>`;
  }
  function drawer(s, now) {
    const d = $('#wd'); if (!d) return;
    const show = !!(W.id && G.byId(W.id));   /* Dec 19: from any section (the command bar opens it too) */
    d.hidden = !show; document.body.classList.toggle('wd-open', show);
    if (!show) return;
    const f = $('#wdf'), c = G.byId(W.id), src = `app.html?watch=${encodeURIComponent(c.code)}`;
    if (f.dataset.src !== src) { f.dataset.src = src; f.src = src; }
    d.classList.toggle('locked', W.locked);
    const lb = d.querySelector('.wd-lock'), lt = W.locked ? 'Take control of their phone' : 'Lock (watch only)'; if (lb.textContent !== lt) lb.textContent = lt;
    patch($('#wdh'), drawerHead(s, now)); patch($('#wds'), drawerSide(s));
  }

  /* ---------- Messages ---------- */
  function composer() {
    const groups = Object.keys(STORY.groups).filter(g => !scope() || scope().includes(g));
    return panel('Send a message to phones', 'their phone buzzes', `<form id="mf" style="display:flex;flex-direction:column;gap:12px">
        <div><label class="lbl" for="mto">To</label><select class="field" id="mto">
          ${scope() ? '' : '<option value="all">Everyone</option>'}
          ${groups.map(g => `<option value="g:${g}">${esc(STORY.groups[g].name)} (group)</option>`).join('')}
          ${cast().slice().sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name))).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
        <div><label class="lbl" for="mtx">Message</label><textarea class="field" id="mtx" placeholder="What should they see?"></textarea></div>
        <div class="row"><button class="btn primary" type="submit">Send <kbd>Ctrl Enter</kbd></button><span class="err" id="me" role="alert"></span></div>
      </form>`);
  }
  /* notes players send the host (HostNote): from their invitation, or from the app all night */
  function hostNotes(s) {
    const all = Object.entries(s.asks || {}).map(([k, n]) => Object.assign({ key: k }, n)).filter(n => n && n.from && G.touches([n.from], scope())).sort((a, b) => (!!a.done - !!b.done) || b.at - a.at);
    const open = all.filter(n => !n.done).length;
    if (!all.length) return panel('Notes from players', 'none yet', '<p class="mute" style="margin:0">Players can write to you from their invitation and, all night, from their phone (Now > Note to the host). Notes land here.</p>');
    return panel(`Notes from players · ${open} new`, 'only the hosts see these', `<div class="hn-list">${all.slice(0, 60).map(n => {
      const c = G.byId(n.from), g = (Pron.profile(n.from, s) || {}).guest;
      return `<div class="hn-item${n.done ? ' done' : ''}"><div class="hn-top"><b>${esc(c ? c.name : n.from)}</b>${g ? `<span class="mute"> · ${esc(g)}</span>` : ''}<span class="hn-when mono">${esc(n.where === 'invite' ? 'invitation' : 'phone')} · ${esc(new Date(n.at).toLocaleDateString([], { month: 'short', day: 'numeric' }))} ${esc(wallTime(n.at))}</span></div>
        <p>${esc(n.text)}</p><div class="acts"><button class="btn small" data-msg="${esc(n.from)}">Reply</button><button class="btn small ghost" data-asknote="${esc(n.key)}">${n.done ? 'Mark as new' : 'Mark as handled'}</button></div></div>`;
    }).join('')}</div>`);
  }
  function sent(s) {
    const rows = Object.values(s.feed || {}).filter(f => G.touches(f.to, scope())).sort((a, b) => b.at - a.at).slice(0, 40);
    return panel(`Sent to phones · ${rows.length}`, '', `<div class="log mono">${rows.map(f => `<div class="ln t-msg"><span class="t">${esc(wallTime(f.at))}</span><span class="g">${esc(G.toLabel(f.to))}</span><span class="x"><b>${esc(f.title)}</b> ${esc(f.text)}</span></div>`).join('') || '<div class="empty">Nothing sent yet.</div>'}</div>`);
  }

  /* ---------- Bebbit (the host sees everything, including removed posts and who really posted) ---------- */
  const hb = { as: 'mod', text: '', photo: null, err: '', show: 'all' };
  const stat = (n, l) => `<div class="stat"><b>${n}</b><small>${l}</small></div>`;
  function bebCompose() {
    const acc = Object.keys(STORY.bebbit.accounts || {});
    return panel('Post to Bebbit', 'appears on every phone instantly', `<form id="bf" style="display:flex;flex-direction:column;gap:12px">
        <div><label class="lbl" for="bas">Post as</label><select class="field" id="bas">
          ${acc.map(a => `<option value="${a}" ${hb.as === a ? 'selected' : ''}>@${esc(STORY.bebbit.accounts[a].name)} (${esc(STORY.bebbit.accounts[a].role)})</option>`).join('')}
          ${STORY.characters.slice().sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name))).map(c => `<option value="${c.id}" ${hb.as === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div><label class="lbl" for="btx">Post</label><textarea class="field" id="btx" maxlength="500" placeholder="Gossip, a leak, an old photo…">${esc(hb.text)}</textarea></div>
        ${hb.photo ? `<div class="row"><img src="${esc(hb.photo)}" alt="Photo to post" style="width:120px;border-radius:10px"><button type="button" class="btn small" data-act="bunphoto">Remove photo</button></div>` : ''}
        <div class="row" style="flex-wrap:wrap"><label class="btn small">Add photo<input type="file" accept="image/*" id="bph" class="hide"></label><button class="btn primary" type="submit">Post now</button><span class="err" role="alert">${esc(hb.err)}</span></div>
      </form>
      <p class="mute" style="font-size:12px;margin-top:10px">Timed posts (like the archive photo) are set in story.js and appear in Now, under Coming up.</p>`);
  }
  function bebStats(s) {
    const ps = Bebbit.list(s), pw = STORY.bebbit.powers || {};
    const pc = STORY.bebbit.photoCount && G.byId(STORY.bebbit.photoCount);
    return panel('At a glance', '', `<div class="stats">${stat(ps.filter(p => !p.deleted).length, 'live posts')}${stat(ps.filter(p => p.photo).length, 'photos')}${stat(ps.filter(p => p.deleted).length, 'removed')}${stat(ps.filter(p => p.hacked).length, 'disguised')}</div>
      ${pc ? `<div class="sys" style="margin-top:10px"><div style="flex:1"><b>${esc(pc.name.split(' ')[0])}'s socialite count</b><small>Different people tagged in ${esc(pc.name.split(' ')[0])}'s photos</small></div><span class="bignum mono">${Bebbit.photoCount(s)}</span></div>` : ''}
      ${Object.entries(pw).map(([id, p]) => `<div class="sys"><div style="flex:1"><b>${esc(G.byId(id).name)}</b><small>${Object.entries(p).map(([k, n]) => `${{ delete: 'removals', trace: 'traces', hack: 'disguised posts' }[k] || k}: ${Bebbit.used(s, id, k)} of ${n} used`).join(' · ')}</small></div></div>`).join('')}`);
  }
  function bebList(s) {
    const all = Bebbit.list(s).sort((a, b) => b.at - a.at);
    const ps = all.filter(p => hb.show === 'all' || (hb.show === 'flag' && (p.deleted || p.hacked || Bebbit.buried(s, p))) || (hb.show === 'photo' && p.photo));
    const fb = (k, l) => `<button class="btn small ghost seg-btn" data-bshow="${k}" aria-pressed="${hb.show === k}">${l}</button>`;
    return panel(`Every post · ${all.length}`, `<span class="filters">${fb('all', 'All')}${fb('photo', 'Photos')}${fb('flag', 'Removed, hidden or disguised')}</span>`,
      ps.map(p => {
        const a = Bebbit.who(p.by), r = Bebbit.who(p.real), img = Bebbit.safeImg(p.photo), tr = s.beb.traces && s.beb.traces[p.id];
        const flags = [p.plant ? '<span class="chip">planted</span>' : '', p.hacked ? `<span class="chip bad">disguised · really ${esc(r.name)}</span>` : '', p.deleted ? `<span class="chip warn">removed by ${esc(G.byId(p.deleted.by) ? G.byId(p.deleted.by).name.split(' ')[0] : 'host')}</span>` : '', Bebbit.buried(s, p) ? `<span class="chip warn">hidden by ${Bebbit.downs(s, p.id)} downvotes · players can't see it</span>` : '', p.keep ? '<span class="chip">shown again by the host</span>' : '', tr ? `<span class="chip">traced by ${esc(G.byId(tr.by).name.split(' ')[0])}</span>` : ''].join(' ');
        return `<div class="post ${p.deleted ? 'gone' : ''}">
          <span class="t mono">${esc(wallTime(p.at))}</span>
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:6px">
            <div><b>${esc(Bebbit.shown(a))}</b> ${flags}</div>
            ${p.text ? `<div>${esc(p.text)}</div>` : ''}${img ? `<img src="${esc(img)}" alt="" style="max-width:220px;border-radius:10px">` : ''}
            <div class="mute" style="font-size:12px">${Bebbit.ups(s, p.id)} up · ${Bebbit.downs(s, p.id)} down · ${Bebbit.comments(s, p.id).length} comments${(p.tags || []).length ? ' · with ' + p.tags.map(t => esc(G.byId(t).name)).join(', ') : ''}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:6px">${Bebbit.buried(s, p) ? `<button class="btn small" data-bkeep="${p.id}">Show again</button>` : ''}
          ${!p.deleted && ME.role === 'main' ? (() => { const pin = (s.wall || {}).pin, on = pin && pin.id === p.id && Date.now() - pin.at < 60000; return `<button class="btn small${on ? ' primary' : ''}" data-bpin="${p.id}" title="Feature this post on the Bebbit wall for a minute">${on ? 'On the wall' : 'Show on wall'}</button>`; })() : ''}
          <button class="btn small ${p.deleted ? '' : 'ghost'}" data-bdel="${p.id}">${p.deleted ? 'Restore' : 'Remove'}</button></div></div>`;
      }).join('') || '<div class="empty">No posts yet.</div>');
  }

  /* ---------- FBI (the host sees every lookup, edit and withdrawn statement) ---------- */
  function fbiLeft(s) {
    const f = s.fbi || {}, sts = Object.values(f.statements || {}), looks = FBI.lookups(s);
    return panel('At a glance', '<button class="btn small" data-act="fbibonus">+1 lookup for the team</button>', `<div class="stats">${stat(FBI.leftN(s) + '/' + FBI.total(s), 'lookups left')}${stat(sts.filter(x => !x.withdrawn).length, 'statements')}${stat(Object.keys(f.warrants || {}).length + '/' + (STORY.fbi.warrants || 0), 'warrants used')}${stat(Object.keys(f.detained || {}).length, 'detained')}</div>`)
      + panel(`Lookups · ${looks.length}`, '', `<div class="log mono">${looks.map(l => `<div class="ln t-cue"><span class="t">${esc(wallTime(l.at))}</span><span class="g">${esc(FBI.first(l.by))}</span><span class="x">"${esc(l.q)}" → ${l.rec ? esc(FBI.rec(l.rec).title) : 'no match'}</span></div>`).join('') || '<div class="empty">No lookups yet.</div>'}</div>`)
      + panel('Warrants and detentions', '', `<div class="log mono">${Object.entries(f.warrants || {}).map(([id, x]) => `<div class="ln t-host"><span class="t">${esc(wallTime(x.at))}</span><span class="g">warrant</span><span class="x">${esc(G.byId(id).name)}</span></div>`).join('')}${Object.entries(f.detained || {}).map(([id, x]) => `<div class="ln t-bad"><span class="t">${esc(wallTime(x.at))}</span><span class="g">detained</span><span class="x">${esc(G.byId(id).name)}</span></div>`).join('') || (Object.keys(f.warrants || {}).length ? '' : '<div class="empty">None yet.</div>')}</div>`);
  }
  function fbiRight(s) {
    const f = s.fbi || {}, sts = Object.entries(f.statements || {}).map(([id, x]) => Object.assign({ id }, x)).sort((a, b) => b.at - a.at);
    const notes = Object.values(f.notes || {}).sort((a, b) => b.at - a.at);
    return panel(`Statement log · ${sts.length}`, 'edits and withdrawals are only visible to you', sts.map(x => `<div class="stmt ${x.withdrawn ? 'gone' : ''}">
        <div class="row between"><span><b>${esc(G.byId(x.subject).name)}</b> <span class="mute">· logged by ${esc(FBI.first(x.by))}</span></span><span class="mono mute" style="font-size:12px">${esc(wallTime(x.at))}</span></div>
        <div class="row" style="gap:6px;flex-wrap:wrap">${x.sworn ? '<span class="chip">sworn</span>' : ''}${x.public ? '<span class="chip ok">released</span>' : ''}${x.withdrawn ? `<span class="chip bad">withdrawn ${esc(wallTime(x.withdrawn))}</span>` : ''}</div>
        <div>"${esc(x.text)}"</div>
        ${(x.edits || []).map(ed => `<div class="mute" style="font-size:12px">Before an edit at ${esc(wallTime(ed.at))}: "${esc(ed.text)}"</div>`).join('')}</div>`).join('') || '<div class="empty">No statements yet.</div>')
      + panel('Team notes', '', `<div class="log mono">${notes.map(n => `<div class="ln t-msg"><span class="t">${esc(wallTime(n.at))}</span><span class="g">${esc(FBI.first(n.by))}</span><span class="x">${esc(n.text)}</span></div>`).join('') || '<div class="empty">None yet.</div>'}</div>`);
  }

  /* ---------- NIGHTWIRE (every wallet, purchase, bid and burner message) ---------- */
  function nwLeft(s) {
    const NWc = STORY.nightwire, n = s.nw || {}, sale = n.sale, bids = Object.values(n.bids || {}).sort((a, b) => b.amt - a.amt);
    /* special accounts first (crew, thief, buyers), then everyone's personal account, richest first */
    const all = NW.wallets(), row = w => {
      const p = NW.pendingState(s, w), fz = NW.frozen(s, w), cfg = NW.fuCfg(w), f = NW.fuOf(s, w);
      /* money tied up: not freed yet · clearing (with "arrive now") · cleared */
      const fu = !cfg ? '' : !f ? ` · ${NW.money(cfg.amt)} tied up` : NW.fuReady(s, f) ? ` · freed ${NW.money(f.amt)}` : ` · ${NW.money(NW.fuCleared(s, f))} of ${NW.money(f.amt)} freed so far, all by ${hmm(f.ready)}`;
      return `<div class="sys ${fz ? 'frozen' : ''}"><div style="flex:1;min-width:0"><b>${esc(NW.wname(w))}${fz ? ` <span class="chip bad">frozen · ${esc(fz.by)}</span>` : ''}</b><small>${all[w].personal ? 'Personal account' : esc([].concat(all[w].members).map(m => m.startsWith('g:') ? STORY.groups[m.slice(2)].name : G.byId(m).name).join(', '))}${p ? ` · ${p.void ? 'client payment VOID' : NW.money(p.amount) + ' due on delivery'}` : ''}${fu}</small></div><span class="mono money">${NW.money(NW.balance(s, w))}</span>${f && !NW.fuReady(s, f) ? `<button class="btn small" data-nwfast="${w}" title="Make the freed-up money arrive now">Arrive now</button>` : ''}<button class="btn small ghost" data-nwfreeze="${w}">${fz ? 'Unfreeze' : 'Freeze'}</button><button class="btn small ghost" data-nwgrant="${w}">± money</button></div>`;
    };
    /* a co-host sees only their own groups' accounts */
    const mineW = w => !scope() || members(w).some(id => { const c = G.byId(id); return c && scope().includes(c.group); }) || [].concat(all[w].members || []).some(m => m.startsWith('g:') && scope().includes(m.slice(2)));
    const special = Object.keys(all).filter(w => !all[w].personal && mineW(w)), personal = Object.keys(all).filter(w => all[w].personal && mineW(w)).sort((a, b) => NW.balance(s, b) - NW.balance(s, a));
    const pct = sale && sale.sold ? Math.min(100, sale.sold.amt / NWc.goal * 100) : 0;
    return panel('Special accounts', 'crew, thief and buyers', special.map(row).join(''))
      + panel(`Everyone's NightBank · ${personal.length}`, 'spending money follows net worth · story.js', `<div class="acct-list">${personal.map(row).join('')}</div>`)
      + panel(`The sale`, `goal <span class="mono">${NW.money(NWc.goal)}</span>`, !sale ? '<div class="empty">The crew hasn\'t opened a sale yet.</div>' : `<div class="deck-n">Asking ${NW.money(sale.ask)} · pitched to ${sale.pitched.map(b => esc(NW.wname(b))).join(', ')}</div>
          <div class="ev-bar" style="margin:10px 0"><i style="width:${pct.toFixed(0)}%"></i></div>
          ${sale.sold ? `<div class="need"><b>SOLD to ${esc(NW.wname(sale.sold.to))} for ${NW.money(sale.sold.amt)}</b><p>${esc(wallTime(sale.sold.at))}</p></div>` : ''}
          <div class="log mono">${bids.map(b => `<div class="ln t-money"><span class="t">${esc(wallTime(b.at))}</span><span class="g">${esc(NW.wname(b.from))}</span><span class="x">bid ${NW.money(b.amt)}</span></div>`).join('') || '<div class="empty">No bids yet.</div>'}</div>`);
  }
  /* the casino, Cameron's loans, freed-up money, freezes and who's been thrown out */
  function moneyGames(s) {
    const cs = STORY.nightwire.casino || {}, st0 = Casino.stats(s), mode = (s.nw || {}).casinoMode || 'auto';
    const loans = NW.loans(s), frozen = Object.entries((s.nw || {}).frozen || {}), out = STORY.characters.filter(c => NW.isOut(s, c.id));
    const st = l => l.status === 'active' ? (NW.isLate(s, l) ? '<span class="chip bad">overdue</span>' : `<span class="chip">due ${hmm(l.due)}</span>`) : `<span class="chip ${l.status === 'paid' ? 'ok' : ''}">${l.status}</span>`;
    const neg = n => (n < 0 ? '−' : '') + NW.money(Math.abs(n));
    const best = st0.best && st0.best.net > 0 ? `${esc(G.byId(st0.best.by) ? G.byId(st0.best.by).name : st0.best.by)} +${NW.money(st0.best.net)} (${st0.best.game})` : 'nobody yet';
    return panel('Money games', `casino ${Casino.isOpen(s) ? '<span class="live-t">open</span>' : 'closed'}`, `
      <div class="mg-mode"><span>Casino</span>${[['auto', 'Follow the clock'], ['open', 'Force open'], ['closed', 'Force closed']].map(([k, l]) => `<button class="btn small ${mode === k ? '' : 'ghost'}" data-csmode="${k}" aria-pressed="${mode === k}">${l}</button>`).join('')}</div>
      <div class="stats mg-stats"><div class="stat"><small>Rounds</small><b>${st0.rounds}${st0.open ? ` <em>+${st0.open} live</em>` : ''}</b></div><div class="stat"><small>Wagered</small><b>${NW.money(st0.wagered)}</b></div><div class="stat"><small>House net</small><b>${neg(st0.houseNet)}</b></div><div class="stat"><small>To ${esc(G.byId(cs.beneficiary) ? G.byId(cs.beneficiary).name.split(' ')[0] : 'foundation')}</small><b>${NW.money(st0.foundation)}</b></div><div class="stat"><small>Harper's fee</small><b>${NW.money(st0.fee)}</b></div></div>
      <div class="mg-games">${st0.games.map(x => `<span><b>${x.g === 'dice' ? 'Lucky dice' : x.g[0].toUpperCase() + x.g.slice(1)}</b> ${x.n} rounds · house ${neg(x.house)}</span>`).join('')}<span><b>Biggest win</b> ${best}</span></div>
      <div class="mg-h">Loans · ${loans.length}</div>
      ${loans.map(l => `<div class="sys"><div style="flex:1;min-width:0"><b>${esc(NW.bname(l))} · ${NW.money(l.amt)} at ${l.rate}%</b><small>repays ${NW.money(l.owed)}${l.court ? ' · frozen by court order' : ''}${l.named ? ' · named publicly' : ''}</small></div>${st(l)}</div>`).join('') || '<div class="empty">No loans yet.</div>'}
      <div class="mg-h">Frozen accounts · ${frozen.length}</div>
      ${frozen.map(([w, f]) => `<div class="sys"><div style="flex:1;min-width:0"><b>${esc(NW.wname(w))}</b><small>${esc(NW.FROZE[f.by] || f.by)} · ${esc(wallTime(f.at))}</small></div><button class="btn small ghost" data-nwfreeze="${w}">Unfreeze</button></div>`).join('') || '<div class="empty">None.</div>'}
      <div class="mg-h">Thrown out · ${out.length}</div>
      ${out.map(c => `<div class="sys"><div style="flex:1;min-width:0"><b>${esc(c.name)}</b><small>no vote, no money moves</small></div><button class="btn small ghost" data-out="${c.id}">Let back in</button></div>`).join('') || '<div class="empty">Nobody. Throw someone out from People.</div>'}`);
  }
  function nwRight(s) {
    const n = s.nw || {}, chat = Object.values(n.chat || {}).sort((a, b) => b.at - a.at).slice(0, 40);
    const buys = NW.txs(s).filter(t => t.to === 'market'), rest = NW.txs(s).filter(t => t.to !== 'market' && t.from !== 'casino' && t.to !== 'casino');
    return (scope() ? '' : moneyGames(s)) + panel(`Market purchases · ${buys.length}`, '', `<div class="log mono">${buys.map(t => `<div class="ln t-money"><span class="t">${esc(wallTime(t.at))}</span><span class="g">${esc(G.byId(t.by) ? G.byId(t.by).name.split(' ')[0] : t.by)}</span><span class="x">"${esc(t.memo)}" · ${NW.money(t.amt)} from ${esc(NW.wname(t.from))}</span></div>`).join('') || '<div class="empty">Nothing bought yet.</div>'}</div>`)
      + panel(`NightBank transfers · ${rest.length}`, '', `<div class="log mono">${rest.map(t => `<div class="ln t-money"><span class="t">${esc(wallTime(t.at))}</span><span class="g">${esc(NW.wname(t.from))}</span><span class="x">→ ${esc(NW.wname(t.to))} ${NW.money(t.amt)}${t.memo ? ` "${esc(t.memo)}"` : ''}</span></div>`).join('') || '<div class="empty">No transfers yet.</div>'}</div>`)
      + panel('Crew burner chat', '', `<div class="log mono">${chat.map(m => `<div class="ln t-join"><span class="t">${esc(wallTime(m.at))}</span><span class="g">${esc(G.byId(m.by).name.split(' ')[0])}</span><span class="x">${esc(m.text)}</span></div>`).join('') || '<div class="empty">Quiet.</div>'}</div>`);
  }

  /* ---------- RSVPs (main host only; replies from rsvp.html, never deleted) ---------- */
  const rv = { q: '', show: 'all' };
  const RV = {
    reply: { yes: 'Coming', maybe: 'Maybe', no: 'Not coming' },
    /* the invitation asks "Leading or large supporting?" (cameo was on the old form) */
    size: { lead: 'Leading', support: 'Large supporting', cameo: 'Cameo (old form)' },
    /* the invitation asks "Which best describes you?"; each answer quietly points to a side */
    world: { guest: 'Guest (spotlight)', fbi: 'FBI (asks questions)', crew: 'Crew (has a plan)', staff: 'Staff (unnoticed)', any: 'Surprise me' }
  };
  const rsvps = s => Object.entries(s.rsvp || {}).map(([id, r]) => Object.assign({ id }, r)).sort((a, b) => b.at - a.at);
  function rsvpHead(s) {
    const all = rsvps(s), live = all.filter(r => !r.archived), n = k => live.filter(r => r.reply === k).length;
    const coming = live.filter(r => r.reply !== 'no'), pluses = coming.filter(r => r.plus);
    /* parts asked for, counting plus-ones too */
    const sizes = coming.map(r => r.size).concat(pluses.map(r => r.plus.size)), cnt = v => sizes.filter(x => x === v).length;
    const castN = coming.filter(r => r.cast).length + pluses.filter(r => r.plus.cast).length, heads = coming.length + pluses.length;
    const fb = (k, l) => `<button class="btn small ghost seg-btn" data-rvshow="${k}" aria-pressed="${rv.show === k}">${l}</button>`;
    return panel('Replies', `<a class="btn small" href="index.html" target="_blank" rel="noopener">Open the invitation page</a> <button class="btn small" data-act="rvcsv">Download spreadsheet</button> <button class="btn small" data-rvbulk="unaccepted">Remind everyone who hasn't accepted</button> <button class="btn small" data-rvbulk="unread">Remind everyone who hasn't read their file</button>`, `
      <div class="stats"><div class="stat"><small>Seats taken</small><b>${SEATS.taken} <span class="rv-of">/ ${Seats.cap()}</span></b></div><div class="stat"><small>Waitlist</small><b>${SEATS.waiting}</b></div><div class="stat"><small>Coming</small><b>${n('yes')}</b></div><div class="stat"><small>Maybe</small><b>${n('maybe')}</b></div><div class="stat"><small>Plus-ones</small><b>${pluses.length}</b></div><div class="stat"><small>Not coming</small><b>${n('no')}</b></div><div class="stat"><small>Cast so far</small><b>${castN}<em class="rv-of"> / ${heads}</em></b></div></div>
      <div class="mg-games rv-tally"><span><b>Part</b> ${Object.entries(RV.size).filter(([k]) => k !== 'cameo' || cnt(k)).map(([k, l]) => `${l} ${cnt(k)}`).join(' · ')}</span><span><b>Headcount</b> ${heads} (${coming.length} replies + ${pluses.length} plus-ones)</span></div>
      <div class="pp-head rv-head2"><div class="pp-search">${I('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>')}<input class="field" id="rvq" placeholder="Search names, emails, notes" value="${esc(rv.q)}" autocomplete="off" aria-label="Search replies"></div>
        <div class="filters">${fb('all', 'All')}${fb('yes', 'Coming')}${fb('maybe', 'Maybe')}${fb('no', 'Not coming')}${fb('uncast', 'Not cast yet')}${fb('archived', 'Archived')}</div></div>`);
  }
  /* ---------- the casting email (Nov 25, Jacob) ----------
     After casting someone, "Email invite" opens your own email (Dickinson) with everything written:
     their character and their personal link (you.html?as=CODE), which opens to an animated reveal
     where they choose pronouns and accept, or ask for something else. Reminders are written to fit
     where they are. Sent times are kept on the RSVP (invite/sent, invite/reminders). */
  const SITE = location.href.replace(/[^/]*([?#].*)?$/, '');
  const youLink = ch => SITE + 'you.html?as=' + encodeURIComponent(ch.code);
  /* co-hosts are cast like players: an RSVP's cast is 'host:fbi' or 'host:crew' (Nov 26).
     chOf() turns a cast value into something with a name, a code and a link either way. */
  const COH = { fbi: 'FBI handler', crew: 'Crew handler' };
  const cohostCh = role => { const h = STORY.hosts.find(x => x.role === role); return h ? { id: 'host:' + role, cohost: role, name: COH[role] || h.label, role: 'Co-host', code: h.code } : null; };
  const chOf = id => id && String(id).startsWith('host:') ? cohostCh(String(id).slice(5)) : G.byId(id);
  const profOf = (s, ch) => ch.cohost ? ((((s || DB.get()) || {}).cohosts || {})[ch.cohost] || {}) : (Pron.profile(ch.id, s) || {});
  const guestPath = ch => ch.cohost ? 'cohosts/' + ch.cohost + '/guest' : 'players/' + ch.id + '/profile/guest';
  const stage = (s, ch) => { const pf = profOf(s, ch), read = ch.cohost ? pf.book : pf.dossier; return pf.accepted ? (read ? 'ready' : 'accepted') : pf.change ? 'change' : pf.opened ? 'opened' : 'new'; };
  function mail(s, who, ch, kind) {
    const fn = who.first || 'there', pr = Pron.of(ch.id, s), I = CONFIG.INVITE || {}, sign = I.HOST || 'Your hosts';
    const when = `When: ${I.DATE || ''}\n${I.TIME || ''}\nWhere: ${I.PLACE || ''}`;
    if (ch.cohost) {
      const st = stage(s, ch), job = ch.cohost === 'fbi' ? 'look after the FBI team' : 'look after the art crew, the thief and the staff';
      if (kind === 'invite') return { subject: `Co-host ${CONFIG.TITLE} with me? (${ch.name})`, body:
`Hi ${fn},

Thank you for helping run ${CONFIG.TITLE}! You'll be the ${ch.name}: on the night you ${job}, keep their cues on time, and help them when they're stuck.

Open your personal link to see the invitation and accept:
${youLink(ch)}

Your host code word is ${ch.code}. Keep it secret: it opens the host terminal and your host book, which give away the whole story.

${when}

Before the night, read your host book. It walks you through everything, step by step.

Thank you!
${sign}` };
      const line = st === 'accepted' ? `Thanks for agreeing to be the ${ch.name}! Your host book is ready. Please read it before the night:` : st === 'ready' ? `A reminder that your host book is here whenever you need it:` : `Just checking in: will you co-host as the ${ch.name}? Your invitation is here:`;
      return { subject: `Reminder: co-hosting ${CONFIG.TITLE}`, body: `Hi ${fn},\n\n${line}\n${st === 'accepted' || st === 'ready' ? SITE + 'books.html' : youLink(ch)}\n\nYour host code word is ${ch.code}.\n\n${when}\n\n${sign}` };
    }
    if (kind === 'invite') return { subject: `Your character for ${CONFIG.TITLE}: ${ch.name}`, body:
`Hi ${fn},

You're in! At ${CONFIG.TITLE} you'll play ${ch.name}, ${ch.role}.

Open your personal link to meet your character. You'll choose your character's pronouns, then accept the part (or ask for a different one):
${youLink(ch)}

Your code word is ${ch.code}. Keep it to yourself: it's your key to the game on the night.

${when}

Before the night, read your file. Your backstory, secrets, goals and who to find are all in it.

See you there,
${sign}` };
    const st = stage(s, ch);
    const line = st === 'new' ? `Your character is still sealed in its envelope. Open your personal link to meet ${ch.name}:`
      : st === 'opened' ? `You've met ${ch.name}, but you haven't accepted yet. Choose your character's pronouns and accept here (or ask for a different part):`
      : st === 'accepted' ? `Thanks for accepting ${ch.name}${pr ? ' (' + pr + ')' : ''}! You haven't opened your file yet. Your secrets and goals are waiting:`
      : `Just a reminder: your file for ${ch.name} is ready whenever you want to read it again:`;
    return { subject: `Reminder: ${CONFIG.TITLE} (${ch.name})`, body:
`Hi ${fn},

${line}
${st === 'accepted' || st === 'ready' ? SITE + 'app.html?tab=me' : youLink(ch)}

Your code word is ${ch.code}.

${when}

${sign}` };
  }
  function inviteBox(s, key, who, chId) {
    const ch = chId && chOf(chId); if (!ch) return '';
    const inv = who.invite || {}, pf = profOf(s, ch), st = stage(s, ch), d = t => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
    /* a four-step tracker: emailed > opened the link > accepted > read their file (a co-host: their host book) */
    const rem = (inv.reminders || []).length, pr = ch.cohost ? '' : Pron.of(ch.id, s), read = ch.cohost ? pf.book : pf.dossier;
    const steps = [
      ['Emailed', inv.sent, inv.sent ? d(inv.sent) + (rem ? ` · ${rem} reminder${rem > 1 ? 's' : ''}` : '') : 'not yet'],
      ['Opened', pf.opened, pf.opened ? d(pf.opened) : ''],
      ['Accepted', pf.accepted, pf.accepted ? (pr || d(pf.accepted)) : ''],
      [ch.cohost ? 'Read book' : 'Read file', read, read ? d(read) : '']
    ];
    const chips = `<ol class="rv-steps" aria-label="Invite progress">${steps.map(([l, on, sub]) => `<li class="${on ? 'on' : ''}"><i aria-hidden="true">${on ? '✓' : ''}</i><span>${l}${sub ? `<small>${esc(sub)}</small>` : ''}</span></li>`).join('')}</ol>`
      + (pf.declined ? '<span class="chip bad">Declined from the invitation</span>' : pf.change && !pf.accepted ? '<span class="chip bad">Asked for a different part</span>' : '');
    const noEmail = !who.email;
    return `<div class="rv-inv">${chips}${pf.change && !pf.accepted ? `<div class="rv-chg">"${esc(((s.changereq || {})[ch.id] || {}).note || pf.change.note || '')}"</div>` : ''}
      <div class="rv-inv-b">${noEmail ? '<span class="mute">No email on file</span>' : `<button class="btn small ${inv.sent ? '' : 'primary'}" data-rvmail="${key}|${inv.sent ? 'remind' : 'invite'}">${inv.sent ? (st === 'ready' ? 'Email again' : 'Email reminder') : 'Email invite'}</button>`}<button class="btn small ghost" data-rvlink="${esc(youLink(ch))}">Copy link</button></div></div>`;
  }
  /* ---------- casting by Claude (Dec 13, Jacob) ----------
     A guest can opt in on the RSVP form (they're told an AI picks the part) and answer five short questions.
     An hourly Claude check-in opens this terminal and works through this queue: for each guest waiting, it reads
     their answers and assigns the open character that suits them best. Claude casts each guest once: once cast
     (rsvp/{id}/auto/cast, auto/pcast for a plus-one), they never come back here. If they turn the part down or ask
     for another, it's Jacob's call: the row says so, and Claude doesn't try again.
     The result goes to rsvpback/{id}/{token}, the one place that guest's own reply card can read. */
  /* the five questions, as the RSVP form asks them (js/invite.js > SURVEY): keep the two in step */
  const SURVEY_Q = ['Describe yourself at a party, in a sentence.', 'Would you rather catch the culprit, pull off the crime, or watch the drama unfold? Why?', 'How do you feel about keeping secrets and lying (in character)?', 'What kind of character would you love to play?', 'Anything you would rather not do?'];
  let SEATS = { of: {}, taken: 0, waiting: 0, full: false };
  const seatOf = (id, plus) => SEATS.of[id + (plus ? ':plus' : '')] || null;
  const autoOn = r =>!!(r && !r.archived && r.reply !== 'no' && r.auto && r.auto.consent && seatOf(r.id) !== null && seatOf(r.id) === 'in');
  const backPath = r => 'rsvpback/' + r.id + '/' + r.token;
  const backOf = ch => ({ name: ch.name, role: ch.role || '', link: youLink(ch) });
  /** the writes that tell an opted-in guest's reply card who they (or their plus-one) are now */
  function tellGuest(u, r, plus, chId) {
    if (!autoOn(r) || !r.token) return;
    const ch = chId && chOf(chId), base = backPath(r) + (plus ? '/plus' : '');
    if (!ch) { if (plus) u[base] = null; else ['name', 'role', 'link'].forEach(k => { u[base + '/' + k] = null; }); return; }
    if (plus) u[base] = backOf(ch);
    else Object.entries(backOf(ch)).forEach(([k, v]) => { u[base + '/' + k] = v; });
  }
  /* the row's casting-by-Claude status: waiting, cast, or turned down (then it's Jacob's call; Claude won't retry) */
  /* the seat chip on each reply: confirmed, or their place on the waitlist (and their plus-one's) */
  function seatChip(r) {
    const one = (v, who) => !v ? '' : v === 'in' ? '' : ` <span class="chip warn" title="${who} moves up when a seat frees">${who === 'Plus-one' ? 'Plus-one: ' : ''}waitlist #${v.slice(1)}</span>`;
    return one(seatOf(r.id), 'Guest') + (r.plus ? one(seatOf(r.id, true), 'Plus-one') : '');
  }
  /* main host: publish the seat count for the invitation page, and tell each guest where they stand (their reply card) */
  let seatsKey = null, seatsHold = 0; const seatSent = {};
  function syncSeats(s) {
    SEATS = Seats.plan(s.rsvp);
    if (ME.role !== 'main' || !s.rsvp || Date.now() < seatsHold) return;
    const pub = { taken: SEATS.taken, cap: Seats.cap(), waiting: SEATS.waiting, full: SEATS.full }, key = JSON.stringify(pub);
    if (seatsKey !== key) { seatsKey = key; quiet(() => Promise.resolve(DB.update({ seats: Object.assign({ at: Date.now() }, pub) })).then(ok => { if (ok === false) { seatsKey = null; seatsHold = Date.now() + 60000; } })); }
    const u = {};
    Object.entries(s.rsvp).forEach(([id, r]) => {
      if (!r || !r.token) return;
      const v = seatOf(id), pv = r.plus ? seatOf(id, true) : null, k = v + '|' + pv;
      if (seatSent[id] === k) return;
      seatSent[id] = k; u['rsvpback/' + id + '/' + r.token + '/seat'] = v; u['rsvpback/' + id + '/' + r.token + '/pseat'] = pv;
    });
    if (Object.keys(u).length) quiet(() => Promise.resolve(DB.update(u)).then(ok => { if (ok === false) { Object.keys(seatSent).forEach(k => delete seatSent[k]); seatsHold = Date.now() + 60000; } }));
  }
  function autoChip(s, r) {
    if (!r.auto || !r.auto.consent || r.reply === 'no') return '';
    if (!r.auto.cast) return r.cast ? '' : ' <span class="chip warn">waiting for Claude</span>';
    const ch = r.cast && chOf(r.cast), pf = ch ? profOf(s, ch) : {};
    if (r.cast !== r.auto.cast.ch) return ' <span class="chip">recast by you</span>';
    return (pf.declined || (pf.change && !pf.accepted)) ? ' <span class="chip bad">turned down Claude\'s pick: your call</span>' : ' <span class="chip ok">cast by Claude</span>';
  }
  const cqPick = {};   /* the choice in each queue dropdown, kept between redraws */
  function takenMap(s) { const t = {}; rsvps(s).forEach(r => { if (r.archived) return; if (r.cast) t[r.cast] = r.id; if (r.plus && r.plus.cast) t[r.plus.cast] = r.id + ':plus'; }); return t; }
  function claudeQueue(s) {
    const all = rsvps(s).filter(autoOn), Q = SURVEY_Q;
    const waits = [];
    all.slice().sort((a, b) => (a.auto.at || a.at) - (b.auto.at || b.at)).forEach(r => {
      if (!r.cast && !r.auto.cast) waits.push([r.id, r, false]);
      if (r.plus && !r.plus.cast && !r.auto.pcast) waits.push([r.id + ':plus', r, true]);
    });
    const done = all.filter(r => r.auto.cast || r.auto.pcast).length;
    const taken = takenMap(s), open = STORY.characters.filter(c => !taken[c.id]);
    const groupsOpen = Object.keys(STORY.groups).map(g => [g, open.filter(c => c.group === g).sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name)))]).filter(([, l]) => l.length);
    const select = key => `<select class="field cq-sel" data-cqpick="${key}" aria-label="Character for this guest"><option value="">Choose a character…</option>${groupsOpen.map(([g, l]) => `<optgroup label="${esc(STORY.groups[g].name)}">${l.map(c => `<option value="${c.id}" ${cqPick[key] === c.id ? 'selected' : ''}>${esc(c.name)} · ${esc(c.role)}${c.key ? ' (key role)' : ''}</option>`).join('')}</optgroup>`).join('')}</select>`;
    const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
    const card = ([key, r, plus]) => {
      const who = plus ? r.plus : r, a = r.auto, ans = a.answers || [];
      return `<div class="cq-item" data-cqitem="${key}"><div class="cq-top"><b>${esc(who.first)} ${esc(who.last)}</b>${who.pronouns ? `<small>${esc(who.pronouns)}</small>` : ''}<span class="chip">${esc(RV.size[who.size] || 'no size given')}</span>${plus ? `<span class="chip">plus-one of ${esc(r.first)} ${esc(r.last)}</span>` : ''}<span class="mute cq-when">waiting since ${esc(ago(a.at || r.at))}</span></div>
        ${plus ? `<p class="cq-a"><b>What ${esc(r.first)} says about them:</b> ${esc(a.plus || '(nothing written)')}</p><p class="cq-a mute"><b>${esc(r.first)}'s own answers, for context:</b> ${ans.filter(Boolean).map(esc).join(' / ')}</p>`
          : Q.map((q, i) => `<p class="cq-a"><b>${esc(q)}</b> ${ans[i] ? esc(ans[i]) : '<span class="mute">(no answer)</span>'}</p>`).join('')}
        ${r.with ? `<p class="cq-a"><b>Storyline with:</b> ${esc(r.with)}</p>` : ''}${r.notes ? `<p class="cq-a"><b>Notes:</b> ${esc(r.notes)}</p>` : ''}${!plus && r.plus ? `<p class="cq-a"><b>Bringing:</b> ${esc(r.plus.first)} ${esc(r.plus.last)} (cast them too)</p>` : ''}
        <div class="cq-act">${select(key)}<button class="btn primary small" data-cqassign="${key}">Assign</button></div></div>`;
    };
    const ref = `<details class="cq-ref"><summary>The ${open.length} open characters (for choosing well)</summary><table class="tbl"><thead><tr><th>Character</th><th>Group</th><th>Role</th><th>What everyone knows</th></tr></thead><tbody>${groupsOpen.map(([g, l]) => l.map(c => `<tr><td><b>${esc(c.name)}</b>${c.key ? ' <span class="chip warn">key role</span>' : ''}</td><td>${esc(STORY.groups[g].name)}</td><td>${esc(c.role)}${c.age ? ', ' + c.age : ''}</td><td class="mute">${esc(c.profile || '')}</td></tr>`).join('')).join('')}</tbody></table></details>`;
    return panel(`Claude casting queue · ${waits.length} waiting`, `${done} cast by Claude so far`, `<p class="deck-n" id="cq-status" data-waiting="${waits.length}">${waits.length ? 'These guests asked to be cast within the hour. Read their answers, choose the open character that suits each one best, then press Assign. Key roles carry the story: give them to guests who sound confident and keen.' : 'Nobody is waiting. Guests who opt in on the RSVP form appear here.'}</p>${waits.map(card).join('')}${waits.length ? ref : ''}`);
  }
  function rsvpList(s) {
    const all = rsvps(s), q = rv.q.trim().toLowerCase();
    /* who already has which character (plus-ones included), so nobody is cast twice */
    const taken = {}; all.forEach(r => { if (r.archived) return; if (r.cast) taken[r.cast] = r.id; if (r.plus && r.plus.cast) taken[r.plus.cast] = r.id + ':plus'; });
    const dupe = r => all.filter(x => x.id !== r.id && !x.archived && (x.first + ' ' + x.last).toLowerCase() === (r.first + ' ' + r.last).toLowerCase()).length > 0;
    const list = all.filter(r => (rv.show === 'archived' ? r.archived : !r.archived) && (rv.show === 'all' || rv.show === 'archived' || (rv.show === 'uncast' ? r.reply !== 'no' && (!r.cast || (r.plus && !r.plus.cast)) : r.reply === rv.show))
      && (!q || [r.first, r.last, r.email, r.with, r.notes, r.pronouns, r.plus && r.plus.first, r.plus && r.plus.last].join(' ').toLowerCase().includes(q)));
    const chars = STORY.characters.slice().sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name)));
    const opt = (key, cur, id, label) => { const t = taken[id] && taken[id] !== key; return `<option value="${id}" ${cur === id ? 'selected' : ''} ${t ? 'disabled' : ''}>${esc(label)}${t ? ' (taken)' : ''}</option>`; };
    const pick = (key, cur, who) => `<select class="field rv-cast" data-rvcast="${key}" aria-label="Cast ${esc(who)} as"><option value="">Not cast</option><optgroup label="Co-hosts">${Object.keys(COH).filter(cohostCh).map(r => opt(key, cur, 'host:' + r, 'Co-host: ' + COH[r])).join('')}</optgroup>${Object.keys(STORY.groups).map(g => `<optgroup label="${esc(STORY.groups[g].name)}">${chars.filter(c => c.group === g).map(c => opt(key, cur, c.id, c.name)).join('')}</optgroup>`).join('')}</select>${cur && chOf(cur) ? `<small class="mono rv-code">${esc(chOf(cur).code)}</small>` : ''}`;
    const face = r => r.photo && /^data:image\/(jpeg|png|webp);base64,/.test(r.photo) ? `<img class="rv-ph" src="${esc(r.photo)}" alt="">` : `<span class="rv-ph none">${esc(initials(r.first + ' ' + r.last))}</span>`;
    return panel(`${rv.show === 'archived' ? 'Archived replies' : 'Every reply'} · ${list.length}`, 'never deleted; changes keep the earlier version', `<div class="tbl-wrap"><table class="tbl rv-tbl"><thead><tr><th>Name</th><th>Reply</th><th>Part</th><th>Email</th><th>Notes</th><th>Character</th><th>Replied</th><th></th></tr></thead><tbody>
      ${list.map(r => `<tr class="${r.archived ? 'gone' : ''}"><td><div class="rv-who">${face(r)}<div><b>${esc(r.first)} ${esc(r.last)}</b>${r.pronouns ? `<small>${esc(r.pronouns)}</small>` : ''}${r.updated ? ` <span class="chip" title="Changed ${(r.history || []).length} time(s)">changed</span>` : ''}${dupe(r) ? ' <span class="chip bad">same name twice?</span>' : ''}${seatChip(r)}${autoChip(s, r)}</div></div></td>
        <td><span class="chip ${r.reply === 'yes' ? 'ok' : r.reply === 'no' ? 'bad' : ''}">${RV.reply[r.reply] || ''}</span></td>
        <td>${RV.size[r.size] || '<span class="mute">—</span>'}${r.world ? `<small class="mute" style="display:block">old form: ${esc(RV.world[r.world] || r.world)}</small>` : ''}</td>
        <td class="mute">${r.email ? esc(r.email) : '—'}</td>
        <td class="rv-notes">${r.with ? `<div><b>With:</b> ${esc(r.with)}</div>` : ''}${r.notes ? `<div>${esc(r.notes)}</div>` : ''}${!r.with && !r.notes ? '<span class="mute">—</span>' : ''}</td>
        <td><div class="rv-castcell">${r.reply === 'no' ? '<span class="mute">—</span>' : pick(r.id, r.cast, r.first) + inviteBox(s, r.id, r, r.cast)}</div></td>
        <td class="mute">${esc(new Date(r.updated || r.at).toLocaleDateString([], { month: 'short', day: 'numeric' }))}</td>
        <td><button class="btn small ghost" data-rvarch="${r.id}">${r.archived ? 'Restore' : 'Archive'}</button></td></tr>
        ${r.plus && r.reply !== 'no' ? `<tr class="rv-plus ${r.archived ? 'gone' : ''}"><td><div class="rv-who"><span class="rv-ph none plus">+1</span><div><b>${esc(r.plus.first)} ${esc(r.plus.last)}</b><small>plus-one of ${esc(r.first)}${r.plus.pronouns ? ' · ' + esc(r.plus.pronouns) : ''}</small></div></div></td><td></td><td>${RV.size[r.plus.size] || '—'}</td><td class="mute">${r.plus.email ? esc(r.plus.email) : '—'}</td><td></td><td><div class="rv-castcell">${pick(r.id + ':plus', r.plus.cast, r.plus.first) + inviteBox(s, r.id + ':plus', r.plus, r.plus.cast)}</div></td><td></td><td></td></tr>` : ''}`).join('') || `<tr><td colspan="8" class="empty">${all.length ? 'Nobody matches.' : 'No replies yet. Share the invitation page to collect them.'}</td></tr>`}
      </tbody></table></div>`);
  }
  /** Everything as a spreadsheet (archived replies included, marked). */
  function rsvpCSV() {
    const s = DB.get(), cell = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const ch = id => id && chOf(id) ? chOf(id) : null;
    const rows = [['First', 'Last', 'Pronouns', 'Reply', 'Part', 'Plus-one of', 'Email', 'Storyline with', 'Notes', 'Has photo', 'Character', 'Code word', 'Replied', 'Changed', 'Archived']];
    rsvps(s).forEach(r => {
      rows.push([r.first, r.last, r.pronouns, RV.reply[r.reply], RV.size[r.size], '', r.email, r.with, r.notes, r.photo ? 'yes' : '', ch(r.cast) ? ch(r.cast).name : (r.cast || ''), ch(r.cast) ? ch(r.cast).code : '', new Date(r.at).toLocaleString(), r.updated ? new Date(r.updated).toLocaleString() : '', r.archived ? 'yes' : '']);
      if (r.plus) rows.push([r.plus.first, r.plus.last, r.plus.pronouns, RV.reply[r.reply], RV.size[r.plus.size], r.first + ' ' + r.last, r.plus.email, '', '', '', ch(r.plus.cast) ? ch(r.plus.cast).name : '', ch(r.plus.cast) ? ch(r.plus.cast).code : '', new Date(r.at).toLocaleString(), '', r.archived ? 'yes' : '']);
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = 'Vanishing Hour RSVPs.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('Spreadsheet downloaded');
  }

  /* ---------- Setup ---------- */
  function setupLen(s) {
    return panel('Phase lengths (minutes)', `total <span class="mono">${hmm(Clock.startOf(s, STORY.phases.length))}</span>`,
      STORY.phases.map((p, i) => `<div class="setrow"><label for="len_${p.id}"><span class="mono dim">${hmm(Clock.startOf(s, i))}</span> ${esc(p.name)}</label><input class="field mono" id="len_${p.id}" data-len="${p.id}" type="number" min="1" max="120" value="${Clock.mins(s, i)}"></div>`).join('')
      + `<p class="mute" style="font-size:12px;margin-top:8px">A change applies the next time that phase starts.</p>`);
  }
  /* the co-hosts: who is cast as each handler (from RSVPs), how far along they are, and the merge switch */
  function coHosts(s) {
    const cast = Handlers.cast(s), on = Handlers.merged(s), main = ME.role === 'main';
    const rows = Object.keys(COH).map(role => {
      const r = cast[role], ch = cohostCh(role); if (!ch) return '';
      const pf = profOf(s, ch), st = !r ? 'Not cast yet (People > Guest list)' : pf.declined ? 'Declined' : pf.accepted ? (pf.book ? 'Accepted · read their book' : 'Accepted · hasn\'t opened their book') : pf.opened ? 'Opened the invitation' : (r.invite && r.invite.sent) ? 'Invitation emailed' : 'Cast, not emailed yet';
      const h = STORY.hosts.find(x => x.role === role) || {};
      return `<div class="sys"><div style="flex:1;min-width:0"><b>${esc(COH[role])}${r ? ' · ' + esc(`${r.first || ''} ${r.last || ''}`.trim()) : ''}</b><small>${esc(st)} · looks after ${esc((h.groups || []).map(g => STORY.groups[g].name).join(', '))}</small></div><span class="mono code">${esc(ch.code)}</span></div>`;
    }).join('');
    const sw = main ? `<label class="check coh-merge"><input type="checkbox" data-set="merge" ${on ? 'checked' : ''}><span><b>Merge the handlers</b> · if a co-host can't make it (even mid-night), one person runs both jobs. Either handler code then sees and runs every handler group, and their host book covers both. Untick to split them again.</span></label>` : (on ? '<p class="deck-n">The main host has merged the handlers: you\'re running both jobs tonight.</p>' : '');
    return panel('Co-hosts', on ? '<span class="chip warn">merged</span>' : 'cast them in RSVPs, like players', rows + sw);
  }
  function setupTools(s, r) {
    return panel('Clock', '', `<label class="check"><input type="checkbox" data-set="auto" ${Clock.auto(s) ? 'checked' : ''}><span>Move to the next phase by itself when time runs out</span></label>
        <div class="setrow"><label for="spd">Test speed (1 = real time; 60 = one minute per second)</label><select class="field" id="spd" data-set="speed">${[1, 10, 30, 60].map(v => `<option value="${v}" ${Clock.speed(s) === v ? 'selected' : ''}>×${v}</option>`).join('')}</select></div>
        <div class="setrow"><label for="jump">Jump to a phase</label><select class="field" id="jump" data-set="jump"><option value="">Choose…</option>${STORY.phases.map((p, i) => `<option value="${i}">${esc(p.short)}</option>`).join('')}</select></div>`)
      + panel('Doors', 'any code word works at any door', [['index.html', 'The invitation (the front page everyone sees first)'], ['gala/', 'The gala door (guests and staff type their code word here)'],['fbi/', 'FBI Headquarters'], ['bebbit/', 'Bebbit'], ['nightwire/', 'Omnizon (NIGHTWIRE)']].map(d => `<div class="sys"><div style="flex:1;min-width:0"><b>${d[1]}</b><small class="mono">${esc(new URL(d[0], location.href).href)}</small></div><a class="btn small" href="${d[0]}" target="_blank" rel="noopener">Open</a></div>`).join(''))
      + panel('Host codes', '', STORY.hosts.map(h => `<div class="sys"><div style="flex:1"><b>${esc(h.label)}</b><small>${h.groups ? 'Sees only: ' + h.groups.map(g => esc(STORY.groups[g].name)).join(', ') : 'Sees everything'}</small></div><span class="mono code">${esc(h.code)}</span></div>`).join(''))
      + coHosts(s)
      + (STORY.coat ? panel('Test the sidequest', (s.setup || {}).coatTest ? '<span class="chip warn">open for testing</span>' : 'safe on the live site', `<p class="deck-n" style="margin-bottom:10px">Opens Cliff's Coat right now without touching the clock, so no cues or messages go to anyone's phone. Sign in as an unplayed character on a second phone or a private window, then open the tag links from the host book (Cliff's Coat > Test it yourself). Oddities work any time.</p><label class="check"><input type="checkbox" data-set="coattest" ${(s.setup || {}).coatTest ? 'checked' : ''}><span><b>Open Cliff's Coat now, for testing</b></span></label><p class="deck-n" style="margin:12px 0 8px">When you're done, turn it off and clear the test runs. This clears only sidequest progress, winners, Cliff's prize money and post, and oddities found. RSVPs, co-hosts and everything else stay.</p><button class="btn" data-act="coatclear">Clear sidequest and oddity test data</button>`) : '')
      + panel('Start over', '', `<p class="deck-n" style="margin-bottom:12px">Clears the clock, messages, sign-ins and the activity log on this computer. The story file isn't touched.</p><button class="btn danger" data-act="reset">Reset the night</button>`, 'danger-zone');
  }

  /* ---------- Vote & reveal (main host only) ---------- */
  function voteLeft(s) {
    const open = Vote.isOpen(s), closed = Vote.isClosed(s), st = (s.vote || {}).state || null;
    const vs = Vote.voters(s), done = Vote.votedList(s), waiting = vs.filter(c => !Vote.done(s, c.id));
    const C = 2 * Math.PI * 56, f = vs.length ? done.length / vs.length : 0;
    const pill = open ? '<span class="pill live"><i></i>Voting open</span>' : closed ? '<span class="pill">Voting closed</span>' : '<span class="pill idle"><i></i>Not open yet</span>';
    const hero = `<section class="card vh-hero"><div class="vh-ring"><svg viewBox="0 0 132 132" aria-hidden="true"><circle class="t" cx="66" cy="66" r="56"/><circle class="v" cx="66" cy="66" r="56" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - f)).toFixed(1)}"/></svg><div><b class="mono">${done.length}</b><small>of ${vs.length} voted</small></div></div>
      <div class="vh-hs">${pill}<b class="vh-t">The accusation</b><p>${st === 'open' ? 'You opened voting.' : st === 'closed' ? 'You closed voting.' : 'Opens by itself when "The accusation" starts, and closes when it ends.'} FBI votes count double.</p>
        <div class="vh-btns">${!open ? '<button class="btn small primary" data-vote="open">Open voting now</button>' : '<button class="btn small" data-vote="close">Close voting</button>'}${st ? '<button class="btn small ghost" data-vote="auto">Follow the clock</button>' : ''}</div></div></section>`;
    const qs = `<div class="vh-two">${Vote.questions().map(([k, label]) => { const T = Vote.tally(s, k), c = T.top && G.byId(T.top);
      return panel(esc(label), T.total ? `${T.total} votes` : '', (c ? `<div class="vh-lead">${Vote.face(c)}<div><small>${T.tie ? 'Tied for the lead' : 'The room\'s pick'}</small><b>${esc(c.name)}</b></div><span class="mono">${T.list[0].n}</span></div>` : '') + Vote.bars(s, k, 6)); }).join('')}</div>`;
    const wait = waiting.length ? panel(`Still to vote · ${waiting.length}`, open ? '<button class="btn small" data-vote="nudge">Nudge them all</button>' : '', `<div class="vh-chips">${waiting.map(c => `<span class="vh-chip">${Vote.face(c, 'sm')}${esc(c.name)}</span>`).join('')}</div>`) : '';
    return hero + qs + wait + arrestPanel(s);
  }
  function arrestPanel(s) {
    const a = Vote.arrest(s), boss = Vote.arrester(s), K = Vote.tally(s, 'killer');
    if (a) { const c = G.byId(a.who); return panel('The arrest', `<button class="btn small ghost" data-vote="unarrest">Undo</button>`, `<div class="vh-mug">${Vote.face(c, 'xl')}<div><small>Arrested at ${esc(wallTime(a.at))}</small><b>${esc(c.name)}</b><small>by ${esc(a.by && G.byId(a.by) ? G.byId(a.by).name : 'the host')}</small></div></div>`); }
    return panel('The arrest', '', `<p class="deck-n">${boss ? esc(boss.name) + ' makes the arrest on their phone once voting closes.' : 'Nobody is set to make the arrest.'} You can also make it for them.</p><div class="vh-btns"><select class="field" id="vharr">${Vote.candidates(s).map(c => `<option value="${c.id}"${c.id === K.top ? ' selected' : ''}>${esc(c.name)}${c.id === K.top ? ' (the room\'s pick)' : ''}</option>`).join('')}</select><button class="btn small" data-vote="arrest">Arrest</button></div>`);
  }
  /* ---------- the morning paper (Nov 25, Jacob) ----------
     Written by the main host from the whole night (only the host has the truth), saved at news,
     and shown by news.html. While news.closed is set, every player's site opens the paper instead. */
  function composePaper(s) {
    /* the vote decides the ending (Dec 23), so the paper names the room's choice */
    const R = STORY.reveal || {}, killer = G.byId(R.killer), arrested = G.byId(Vote.tally(s, 'killer').top) || null;
    const K = Vote.tally(s, 'killer'), T = Vote.tally(s, 'thief'), nm = id => (G.byId(id) || { name: id }).name;
    const sale = s.nw && s.nw.sale, sold = sale && sale.sold;
    const players = {}; Object.values(s.rsvp || {}).forEach(r => { if (!r || r.archived) return; if (r.cast) players[r.cast] = `${r.first || ''} ${r.last || ''}`.trim(); if (r.plus && r.plus.cast) players[r.plus.cast] = `${r.plus.first || ''} ${r.plus.last || ''}`.trim(); });
    const right = arrested && killer && arrested.id === killer.id;
    /* the front page is written in the locked story (STORY.reveal.paper), so this public file gives nothing away */
    const PP = R.paper || {}, fill = t => String(t || '').split('{killer}').join(killer ? killer.name : 'the killer').split('{arrested}').join(arrested ? arrested.name : 'someone');
    const pk = (right ? PP.right : arrested ? PP.wrong : PP.none) || { head: 'Double murder at the Ashgrove gala', deck: 'Two dead and a painting gone.' };
    const lead = { kicker: 'The Ashgrove murders', head: fill(pk.head), deck: fill(pk.deck), body: (PP.common || []).concat(pk.body || []).map(fill) };
    const stories = [];
    stories.push({ head: sold ? `The Vanishing Hour sold for ${NW.money(sold.amt)}` : 'The Vanishing Hour never left the building', body: sold ? `The art crew sold the stolen painting to ${NW.wname(sold.to)} through a private listing. ${T.top ? `Most of the room blamed ${nm(T.top)} for the theft.` : ''}` : `The art crew stole the painting but never found a buyer. ${T.top ? `Most of the room blamed ${nm(T.top)} for the theft.` : ''}` });
    if (PP.diamond) stories.push({ head: PP.diamond.head, body: fill(PP.diamond.body) });
    const cs = typeof Casino !== 'undefined' ? Casino.stats(s) : null;
    if (cs && cs.rounds) stories.push({ head: cs.foundation >= 0 ? `Charity casino raises ${NW.money(cs.foundation)}` : `Charity casino loses ${NW.money(-cs.foundation)}`, body: `${cs.rounds} rounds were played and ${NW.money(cs.wagered)} was wagered.${cs.best && cs.best.net > 0 ? ` The biggest win: ${NW.money(cs.best.net)} for ${nm(cs.best.by)}.` : ''}` });
    const L = NW.loans(s), coll = L.filter(l => l.status === 'collections'), favor = L.filter(l => l.status === 'favor');
    if (L.length) stories.push({ head: 'Thorne Capital does a brisk trade', body: `${L.filter(l => l.status !== 'offer' && l.status !== 'declined' && l.status !== 'withdrawn').length} loans at up to ${(STORY.nightwire.lending || {}).rateMax || 800}% interest.${favor.length ? ` ${favor.length} paid off with a favor.` : ''}${coll.length ? ` Sent to collections: ${coll.map(l => nm(l.borrower)).join(', ')}.` : ''}` });
    /* Cliff's Coat (the NFC sidequest, Nov 26): who found it first */
    const huntWon = Object.entries((s.hunt || {}).won || {}).sort((a, b) => a[1] - b[1]), CQ = STORY.coat, EP = (STORY.eggs || {}).paper || {};
    if (CQ && huntWon.length) stories.push({ head: `${nm(huntWon[0][0])} finds Cliff's coat`, body: `A beige trench coat went missing at the Ashgrove gala shortly after eight. ${nm(huntWon[0][0])} tracked it down first${huntWon.length > 1 ? `, ahead of ${huntWon.length - 1} other${huntWon.length > 2 ? 's' : ''}` : ''}. Its owner, a guest named Cliff, was described as "inconsolable, then extremely consolable."` });
    /* the back page: horoscopes, classifieds and corrections (STORY.eggs.paper) */
    const extras = EP.horoscopes ? { horoscopes: EP.horoscopes, classifieds: [huntWon.length ? String(EP.found || '').split('{name}').join(nm(huntWon[0][0])) : EP.lost].filter(Boolean).concat(EP.classifieds || []), corrections: EP.corrections || '' } : null;
    const dusty = Object.entries((STORY.vote || {}).people || {}).map(([id, w]) => G.byId(id) ? `${G.byId(id).name} voted ${w === 3 ? 'three' : w} times. Nobody noticed.` : '').filter(Boolean);
    const votes = Object.keys(Vote.ballots(s)).length;
    /* pronoun tags are filled in now, with tonight's choices, since the paper may be read where the story isn't loaded */
    return JSON.parse(Pron.fill(JSON.stringify({
      at: Date.now(), closed: true, paper: 'The Harbor Ledger', edition: 'The day after the Ashgrove Gala',
      lead,
      stories, sources: dusty,
      extras,
      vote: { killer: K.bars ? K.bars : null, votes, topKiller: K.top ? nm(K.top) : null, topThief: T.top ? nm(T.top) : null },
      truth: (R.chapters || []).map(ch => ({ kicker: ch.kicker || '', title: ch.title + (ch.big ? ' ' + ch.big : ''), body: ch.body || [] })),
      results: Reveal.results(s).map(x => ({ who: x.who, win: !!x.win, why: x.why })),
      awards: Reveal.awards(s).map(a => ({ title: a.title, who: a.who, why: a.why })),
      cast: STORY.characters.filter(c => !G.noshow(s, c.id)).map(c => ({ name: c.name, role: c.role, player: players[c.id] || '', pronouns: Pron.of(c.id, s) || '' }))
    })));
  }
  function revealRight(s) {
    const all = Reveal.slides(s), i = Reveal.step(s), cur = all[i];
    const view = cur ? Vote.slideHTML(Object.assign({}, cur, { say: null })) : `<div class="vh-idle"><b>${esc(CONFIG.TITLE)}</b>The reveal hasn't started. The big screen and every phone follow along as you step through it.</div>`;
    const stage = `<div class="vh-stage">${cur ? `<span class="vh-pos">${i + 1} / ${all.length}</span>` : ''}${view}</div>`;
    const ctl = `<div class="vh-ctl2"><button class="btn" data-rv-step="${i - 1}" ${i < 0 ? 'disabled' : ''}>Back</button><button class="btn primary vh-next" data-rv-step="${i + 1}" ${i >= all.length - 1 ? 'disabled' : ''}>${i < 0 ? 'Start the reveal' : i >= all.length - 1 ? 'The end' : 'Next: ' + esc(all[i + 1].title)}</button><a class="btn" href="reveal.html" target="_blank">Big screen</a>${i >= 0 ? '<button class="btn ghost" data-rv-step="-1">Clear</button>' : ''}</div>`;
    const say = cur && cur.say ? `<div class="vh-say"><small>Read aloud</small>"${esc(cur.say)}"</div>` : '';
    const groups = [['The vote', x => !x.chapter && !['results', 'awards', 'end'].includes(x.id)], ['The truth', x => !!x.chapter], ['The end', x => ['results', 'awards', 'end'].includes(x.id)]];
    const list = groups.map(([g, fn]) => `<div class="vh-grp">${g}</div><ol class="vh-steps">${all.map((x, k) => fn(x) ? `<li><button data-rv-step="${k}" class="${k === i ? 'on' : k < i ? 'done' : ''}"><span class="mono">${String(k + 1).padStart(2, '0')}</span>${esc(x.title)}${x.big ? ' ' + esc(x.big) : ''}</button></li>` : '').join('')}</ol>`).join('');
    const res = Reveal.results(s).map(x => `<div class="vh-r ${x.win ? 'win' : 'lose'}"><div class="vh-ri"><i aria-hidden="true">${x.win ? '✓' : '✕'}</i><div><b>${esc(x.who)} ${x.win ? 'won' : 'lost'}</b><small>${esc(x.why)}</small></div></div><div class="vh-seg">${[['auto', 'Auto'], ['win', 'Won'], ['lose', 'Lost']].map(([v, l]) => `<button data-rv-ov="${x.key}:${v}" aria-pressed="${v === 'auto' ? !x.overruled : x.overruled && (v === 'win') === x.win}">${l}</button>`).join('')}</div></div>`).join('');
    const np = s.news || null;
    const paper = `<p class="mute" style="margin:0 0 10px">When the night is over, end it here. The host terminal writes the morning paper from everything that happened tonight, and every phone switches to it. The rest of the site closes.</p>
      ${np && np.closed ? `<div class="mg-games"><span class="chip ok">Site closed · paper out since ${esc(wallTime(np.at))}</span></div><div class="acts"><a class="btn small primary" href="news.html" target="_blank" rel="noopener">Read the paper</a><button class="btn small" data-paper="refresh">Rewrite the paper</button><button class="btn small ghost" data-paper="reopen">Reopen the site</button></div>`
        : `<div class="acts"><button class="btn primary" data-paper="close">End the night: print the paper and close the site</button></div>`}`;
    return panel('The reveal', 'what the room sees right now', stage + ctl + say + list) + panel('Who won', 'worked out from the vote · overrule any side', res) + panel('The morning paper', 'the last thing anyone sees', paper);
  }  function voteAct(a) {
    const s = DB.fresh(), u = {}, msg = (to, title, text) => { u['feed/' + uid('v')] = { to, title, text, at: Date.now(), kind: 'msg' }; };
    if (a === 'open') { u['vote/state'] = 'open'; msg(['all'], 'Cast your vote', 'Voting is open. Who stole the painting? Who is the killer? Vote on your Now screen.'); Clock.log(u, 'host', 'Opened voting.'); DB.update(u); return toast('Voting is open', 'gold'); }
    if (a === 'close') {
      if (!Ask.sure('Close voting now? Phones stop taking votes, and the FBI makes the arrest.', () => voteAct(a), { title: 'The accusation', ok: 'Close voting' })) return;
      u['vote/state'] = 'closed'; msg(['all'], 'Voting is closed', 'The votes are in. Watch the FBI.'); Clock.log(u, 'host', 'Closed voting.'); DB.update(u); return toast('Voting closed');
    }
    if (a === 'auto') { u['vote/state'] = null; Clock.log(u, 'host', 'Voting follows the clock again.'); DB.update(u); return toast('Voting follows the clock'); }
    if (a === 'nudge') {
      const ids = Vote.voters(s).filter(c => !Vote.done(s, c.id)).map(c => c.id); if (!ids.length) return;
      msg(ids, 'Your vote', "You haven't voted yet. Open your Now screen and answer both questions before voting closes."); Clock.log(u, 'host', `Nudged ${ids.length} players to vote.`); DB.update(u); return toast(`Nudged ${ids.length}`);
    }
    if (a === 'arrest') {
      const sel = $('#vharr'), c = sel && G.byId(sel.value); if (!c) return;
      if (!Ask.sure(`Arrest ${c.name} for the murders? Every phone is told.`, () => voteAct(a), { title: 'The arrest', ok: 'Arrest', danger: true })) return;
      Vote.makeArrest(c.id, null); return toast(c.name + ' arrested', 'gold');
    }
    if (a === 'unarrest') { u['vote/arrest'] = null; Clock.log(u, 'host', 'Undid the arrest.'); DB.update(u); return toast('Arrest undone'); }
  }

  /* ---------- keyboard shortcuts sheet ---------- */  function keysSheet() {
    const k = (keys, what) => `<div><span>${keys.map(x => `<kbd>${x}</kbd>`).join(' ')}</span><span>${what}</span></div>`;
    return `<div class="ht-keys-card" role="dialog" aria-label="Keyboard shortcuts"><div class="card-h"><span>Keyboard shortcuts</span><button class="btn small ghost" data-act="keys">Close <kbd>Esc</kbd></button></div>
      <div class="ht-keys-grid">${k(['Space'], 'Pause / resume (or start the night)')}${k(['+'], 'Add 5 minutes to this phase')}${k(['−'], 'Take away 1 minute')}${k(['N'], 'Next phase')}${k(['B'], 'Back one phase')}${k(['M'], 'Type a quick message')}${k(['/'], 'Search the cast')}${k(['Ctrl', 'K'], 'Command bar: type what you want')}${k(['Ctrl', 'Z'], 'Undo your last change')}${k(['1', '…', '6'], 'Now, People, Messages, Worlds, Finale, Setup')}${k(['Ctrl', 'Enter'], 'Send a message')}${k(['P'], 'Hide the screen (privacy blur)')}${k(['Esc'], 'Leave a text box')}${k(['?'], 'Show this sheet')}</div>
      <p class="mute" style="font-size:12px;margin-top:12px">Shortcuts never fire while you're typing in a box. Next and Back always ask first.</p></div>`;
  }

  /* ---------- page ---------- */
  function shell() {
    root.innerHTML = `<div class="ac-app"><aside class="ac-side" id="side"></aside><div class="ac-main"><header class="ac-show" id="show"></header><main class="ac-wrap" id="wrap"></main></div></div>
      <nav class="ac-bottom" id="bottom" aria-label="Places"></nav><button class="ac-fab" data-act="cmd" aria-label="Search or do anything">${CI.search}</button>
      <div class="ht-toast" id="toast" role="status" aria-live="polite"></div><div class="ht-keys" id="keys" hidden></div>
      <aside class="wd" id="wd" hidden aria-label="Watching a player"><div id="wdh"></div><div class="wd-cols"><div class="wd-phone"><div class="wd-frame"><iframe id="wdf" title="Live view of their phone"></iframe><div class="wd-shield"></div></div><button class="btn small wd-lock" data-act="wlock"></button><small class="wd-note">Locked: you're only watching. Take control to tap around their phone as them (anything you do really happens).</small></div><div class="wd-side" id="wds"></div></div></aside>
      <div class="ht-privacy" id="privacy" hidden><button data-act="privacy" aria-label="Show the screen">${CI.eye}<b>Screen hidden</b><small>Press <kbd>P</kbd> or click to show it again</small></button></div>`;
    setPrivate(sessionStorage.getItem('vh:private') === '1');
    render();
  }
  /* privacy: blur the whole console when someone walks behind you. The clock keeps running underneath. */
  function setPrivate(on) {
    document.body.classList.toggle('ht-private', on);
    const p = $('#privacy'); if (p) p.hidden = !on;
    try { sessionStorage.setItem('vh:private', on ? '1' : '0'); } catch (e) { /* private mode */ }
    if (on && document.activeElement) document.activeElement.blur();
  }
  /* don't redraw while a finger or mouse button is down, or the tap would be lost */
  let holding = false;
  document.addEventListener('pointerdown', () => { holding = true; });
  ['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, () => { holding = false; setTimeout(render, 0); }));
  /* briefly add a class to the page (entrances, the phase-change flash) */
  function pulse(cls, ms) { const w = $('#wrap'); if (!w) return; w.classList.remove(cls); void w.offsetWidth; w.classList.add(cls); setTimeout(() => w.classList.remove(cls), ms); }
  const col = (id, extra) => `<div id="${id}" class="col"${extra || ''}></div>`;
  /* leave a section alone while someone is typing in it */
  const keep = id => { const el = $('#' + id), a = document.activeElement; return !!(el && a && el.contains(a) && a.matches('input, textarea, select')); };
  /* each place's columns; the ids (p0–p3) are the ones the section code has always filled */
  function layout(t, sb) {
    const two = (a, b) => `<div class="ac-grid even"><div class="ac-col">${a}</div><div class="ac-col">${b}</div></div>`, ph = '<div id="ph"></div>';
    if (t === 'now') return `<div class="ac-grid ac-gnow"><div class="ac-col">${col('n1')}</div><div class="ac-col ac-aside">${col('n2')}${col('n3')}</div></div>`;
    if (t === 'people') return ph + (sb === 'guests' ? col('p1') + col('p2') : col('p0') + col('p1'));
    if (t === 'messages') return ph + two(col('p2'), col('p1') + col('p3'));
    if (t === 'worlds' && sb === 'bebbit') return ph + two(col('p1') + col('p3'), col('p2'));
    if (t === 'worlds' && sb === 'games') return ph + col('p1');
    if (t === 'setup' && sb === 'print') return ph + col('p1');
    return ph + two(col('p1'), col('p2'));
  }
  let lastPhase = null;
  function render() {
    if (!ME || !$('#wrap') || holding) return;
    const s = DB.get(), now = Date.now(), r = Clock.read(s, now);
    if (lastPhase !== null && lastPhase !== r.i) { setTimeout(() => pulse('flash', 1700), 0); if (r.phase) toast('Now: ' + r.phase.name, 'gold'); }
    lastPhase = r.i;
    if (!order().includes(tab)) tab = 'now';
    const sb = subOf(tab), key = tab + ':' + sb;
    patch($('#side'), side(s, r, now)); patch($('#show'), show(s, r, now)); patch($('#bottom'), bottom(s, r, now));
    const w = $('#wrap');
    if (w.dataset.view !== key) { w.dataset.view = key; w.innerHTML = layout(tab, sb); }
    drawer(s, now);
    if (tab === 'now') {
      patch($('#n1'), (r.state === 'before' ? heroBefore(s, now) + sayCard(s, STORY.phases[0], 'Your opening line') : r.state === 'over' ? heroOver() : sayCard(s, r.phase, r.state === 'paused' ? 'Paused · say this when you resume' : 'Say this now')) + comingUp(s, r) + feedCard(s));
      patch($('#n2'), needsCard(s, r, now)); patch($('#n3'), roomCard(s, now) + quickCard());
      return;
    }
    patch($('#ph'), pageHead(s, now));
    if (tab === 'people') {
      if (sb === 'guests') { if (!keep('p1')) patch($('#p1'), rsvpHead(s)); patch($('#p2'), claudeQueue(s) + rsvpList(s)); }
      else { if (!keep('p0')) patch($('#p0'), peopleHead(s, now)); patch($('#p1'), peopleGrid(s, now)); }
    }
    else if (tab === 'messages') { if (!keep('p1')) patch($('#p1'), composer() + schedForm()); patch($('#p3'), schedList(s)); patch($('#p2'), hostNotes(s) + sent(s)); }
    else if (tab === 'worlds') {
      if (sb === 'bebbit') { if (!keep('p1')) patch($('#p1'), bebCompose()); patch($('#p3'), bebStats(s)); patch($('#p2'), bebList(s)); }
      else if (sb === 'fbi') { patch($('#p1'), fbiLeft(s) + evidence(s)); patch($('#p2'), fbiRight(s)); }
      else if (sb === 'nightwire') { patch($('#p1'), nwLeft(s)); patch($('#p2'), nwRight(s)); }
      else if (sb === 'games') patch($('#p1'), panel('Mini-games', scope() ? 'your groups\' games' : 'open, close, solve or nudge', typeof Games !== 'undefined' ? Games.hostPanel(s, scope()) : ''));
    }
    else if (tab === 'finale') { if (!keep('p1')) patch($('#p1'), voteLeft(s)); patch($('#p2'), revealRight(s)); }
    else if (tab === 'setup') {
      if (sb === 'health') { patch($('#p1'), healthLeft(s, now)); patch($('#p2'), healthRight(s)); }
      else if (sb === 'print') patch($('#p1'), printedEvidence(s));
      else { if (!document.activeElement || !document.activeElement.matches('[data-len]')) patch($('#p1'), setupLen(s)); patch($('#p2'), setupTools(s, r)); }
    }
  }
  /** go to a place (and optionally one of its sections). Old section names still work (ALIAS). */
  function go(t, s2) {
    const a = ALIAS[t]; if (a) { t = a[0]; s2 = s2 || a[1]; }
    if (!order().includes(t)) return;
    if (s2) sub[t] = s2;
    const was = $('#wrap') && $('#wrap').dataset.view;
    tab = t; render();
    if ($('#wrap') && $('#wrap').dataset.view !== was) { pulse('enter', 600); window.scrollTo(0, 0); }
  }
  /* ---------- Health (Nov 23): connections, errors from phones, and every host action ---------- */
  function phoneRows(s, now) {
    const rank = { offline: 0, flaky: 1, 'never signed in': 2, online: 3, 'no-show': 4 };
    return cast().map(c => {
      const p = G.signedIn(s, c.id), drops = (p && p.net && p.net.drops) || 0;
      const state = G.noshow(s, c.id) ? 'no-show' : !p ? 'never signed in' : G.online(s, c.id, now) ? (drops >= 3 ? 'flaky' : 'online') : 'offline';
      return { c, p, drops, state };
    }).sort((a, b) => rank[a.state] - rank[b.state] || a.c.name.localeCompare(b.c.name));
  }
  const errLines = s => Object.values(s.log || {}).filter(l => l.tag === 'error');
  /* the rail badge: errors in the last 10 minutes, plus key players who dropped off once the night is on */
  function healthIssues(s, now) {
    const live = Clock.read(s, now).state !== 'before';
    return errLines(s).filter(l => now - l.at < 600000).length + (live ? phoneRows(s, now).filter(x => x.state === 'offline' && x.c.key).length : 0);
  }
  function healthLeft(s, now) {
    const n = DB.net ? DB.net() : { online: true, drops: 0 }, rows = phoneRows(s, now);
    const count = k => rows.filter(x => x.state === k).length;
    const col = { online: 'var(--accent)', flaky: '#d9a43a', offline: 'var(--danger)', 'never signed in': 'var(--mute)', 'no-show': 'var(--mute)' };
    const head = `<div class="sys"><div style="flex:1;min-width:0"><b>This terminal <span class="dot ${n.online ? 'on' : ''}"></span></b><small>${DB.backend === 'firebase' ? 'Online database' : 'Test mode (this computer only)'} · ${n.online ? 'connected' : 'NOT connected, reconnecting…'}${n.drops ? ' · dropped ' + n.drops + (n.drops > 1 ? ' times' : ' time') : ''}</small></div></div>
      <div class="sys"><div style="flex:1;min-width:0"><b>${count('online') + count('flaky')} of ${rows.length - count('no-show')} phones connected</b><small>${count('offline')} dropped off · ${count('flaky')} flaky (3+ drops) · ${count('never signed in')} never signed in · ${count('no-show')} no-shows</small></div></div>`;
    const list = rows.map(x => `<div class="sys"><div style="flex:1;min-width:0"><b>${esc(x.c.name)}${x.c.key ? ' · key player' : ''}</b><small>${esc((STORY.groups[x.c.group] || {}).name || x.c.group)}${x.p && x.p.seen ? ' · seen ' + ago(x.p.seen, now) : ''}${x.drops ? ' · ' + x.drops + (x.drops > 1 ? ' drops' : ' drop') : ''}${x.p && x.p.net && x.p.net.dev ? ' · ' + esc(x.p.net.dev) : ''}</small></div><span class="mono" style="font-size:11px;color:${col[x.state]}">${esc(x.state.toUpperCase())}</span></div>`).join('');
    return panel('Connections', 'every phone, problems first', head + list);
  }
  function healthRight(s) {
    const logs = Object.values(s.log || {}).sort((a, b) => b.at - a.at);
    const who = by => !by ? '' : by.startsWith('host:') ? ({ main: 'Main host', fbi: 'FBI handler', crew: 'Crew handler' }[by.slice(5)] || 'Host') : (G.byId(by) || { name: by }).name;
    const errs = logs.filter(l => l.tag === 'error').slice(0, 30);
    const acts = logs.filter(l => (l.by || '').startsWith('host:') || ['clock', 'host'].includes(l.tag)).slice(0, 50);
    const row = l => `<div class="sys"><div style="flex:1;min-width:0"><b>${esc(l.text)}</b><small>${esc(wallTime(l.at))}${l.by ? ' · ' + esc(who(l.by)) : ''}</small></div></div>`;
    return panel('Errors from phones', errs.length ? errs.length + ' reported' : 'none', errs.map(row).join('') || '<div class="empty">No errors reported. Phones send one here by themselves if something goes wrong.</div>')
      + panel('Host actions', 'who did what, newest first', acts.map(row).join('') || '<div class="empty">Nothing yet.</div>');
  }
  /* the printed evidence: which tags have been scanned, and the print page */
  function printedEvidence(s) {
    const list = STORY.evidence || [], ev = s.ev || {};
    return panel('Printing', `<a class="btn small" href="print.html" target="_blank" rel="noopener">Evidence</a> <a class="btn small" href="posters.html" target="_blank" rel="noopener">Posters and signs</a> <a class="btn small" href="badges.html" target="_blank" rel="noopener">Badges</a> <a class="btn small" href="books.html" target="_blank" rel="noopener">Host books, cheat cards, dossiers</a>`,
      `<p class="deck-n" style="margin-bottom:10px">Each piece prints with an FBI evidence sticker and a QR code. Scanning it marks the clue found and puts a copy in every player's evidence room.</p>` +
      list.map(e => `<div class="sys"><div style="flex:1;min-width:0"><b>Item ${e.item} · ${esc(e.title)}</b><small>${esc(e.holder)}${e.clue ? ' · clue ' + e.clue : ''}</small></div><span class="mono" style="font-size:12px;color:${ev[e.code] ? 'var(--accent)' : 'var(--mute)'}">${ev[e.code] ? 'scanned ' + esc(wallTime(ev[e.code].at)) : 'not scanned'}</span></div>`).join(''));
  }

  /* ---------- undo (Dec 19) ----------
     Every host action writes a line to the activity log. When a write carries one, the terminal also remembers
     what that write changed (the values just before it), so Undo (Ctrl+Z, or the button in the top bar) can put
     them back. Automatic work (the clock, cues, scheduled sends, handler merges) is never on the list.
     A buzz can't be unbuzzed; an undone message disappears from phones, though they may have seen it. */
  const UNDO = []; let auto = 0, undoing = false;
  const quiet = fn => { auto++; try { return fn(); } finally { auto--; } };
  {
    const raw = DB.update.bind(DB);
    DB.update = u => {
      try {
        const keys = Object.keys(u || {}), log = keys.filter(k => k.startsWith('log/')).map(k => u[k]).find(l => l && l.text);
        if (!auto && !undoing && ME && log && keys.some(k => !k.startsWith('log/'))) {
          const view = DB.get() || {}, inv = {};
          keys.forEach(k => { if (k.startsWith('log/')) return; const prev = getPath(view, k); inv[k] = prev === undefined ? null : JSON.parse(JSON.stringify(prev)); });
          UNDO.push({ label: log.text, inv, at: Date.now() }); if (UNDO.length > 25) UNDO.shift();
        }
      } catch (e) { console.warn('[undo]', e); }
      return raw(u);
    };
  }
  function undo() {
    const x = UNDO[UNDO.length - 1]; if (!x) return toast('Nothing to undo');
    if (!Ask.sure(`Undo this? “${x.label}”`, undo, { title: 'Undo', ok: 'Undo it' })) return;
    UNDO.pop();
    const u = Object.assign({}, x.inv); Clock.log(u, 'host', 'Undid: ' + x.label);
    undoing = true; try { DB.update(u); } finally { undoing = false; }
    toast('Undone: ' + x.label.slice(0, 70)); render();
  }

  /* ---------- money, the one place it changes by hand (the ± buttons and the command bar) ---------- */
  function grant(w, amt) {
    const u = { ['nw/tx/' + uid('t')]: amt > 0 ? { from: 'host', to: w, amt, memo: 'Host adjustment', by: 'host', at: Date.now() } : { from: w, to: 'host', amt: -amt, memo: 'Host adjustment', by: 'host', at: Date.now() } };
    /* the account holder's phone gets a bank notice, like a real deposit or charge */
    NW.membersOf(w).forEach(id => { u['feed/' + uid('w')] = { to: [id], title: 'NightBank', text: amt > 0 ? `${NW.money(amt)} was deposited to your account.` : `${NW.money(-amt)} was withdrawn from your account.`, at: Date.now(), kind: 'nw' }; });
    Clock.log(u, 'host', `${amt > 0 ? 'Added' : 'Removed'} ${NW.money(Math.abs(amt))} ${amt > 0 ? 'to' : 'from'} ${NW.wname(w)}.`); DB.update(u); toast(`${amt > 0 ? '+' : '−'}${NW.money(Math.abs(amt))} · ${NW.wname(w)}`);
  }
  /* press one of the terminal's own buttons from code (the command bar reuses their checks and confirmations) */
  const fire = (attr, val) => { const b = document.createElement('button'); b.setAttribute(attr, val); hostClick({ target: b }); };

  /* ---------- send later (Dec 19): a message or a buzz at a set time ----------
     Saved in the hosts-only place (sched/{id}). The main host's terminal sends each one when its time comes,
     so it only goes out while that terminal is open; one more than 10 minutes late is marked missed instead. */
  const fmtAt = ts => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  /** the next time the clock reads h:m (no am/pm given: whichever of the two comes first) */
  function atTime(h, m, ap, exact) {
    h = Number(h); m = Number(m) || 0; if (!(h >= 0 && h < 24 && m >= 0 && m < 60)) return null;
    const hours = exact || h > 12 || h === 0 ? [h] : ap ? [(h % 12) + (ap === 'pm' ? 12 : 0)] : [h % 12, (h % 12) + 12];
    const c = []; for (const d of [0, 1]) for (const hh of hours) { const x = new Date(); x.setSeconds(0, 0); x.setDate(x.getDate() + d); x.setHours(hh, m); c.push(x.getTime()); }
    return c.filter(x => x > Date.now()).sort((a, b) => a - b)[0] || null;
  }
  function schedule(at, job) {
    if (!at) return toast("That time didn't make sense", 'warn');
    const u = { ['sched/' + uid('s')]: Object.assign({ at, made: Date.now(), by: ME.role }, job) };
    Clock.log(u, 'host', `Scheduled ${job.kind === 'pulse' ? 'a buzz' : 'a message to ' + G.toLabel(job.to)} for ${fmtAt(at)}: ${job.kind === 'pulse' ? job.title : job.text}`);
    DB.update(u); toast(`Scheduled for ${fmtAt(at)}`);
  }
  function fireDue() {
    const s = DB.get() || {}, now = Date.now();
    Object.entries(s.sched || {}).forEach(([k, j]) => {
      if (!j || j.done || !j.at || j.at > now) return;
      quiet(() => {
        if (now - j.at > 600000) return DB.update({ ['sched/' + k + '/done']: now, ['sched/' + k + '/missed']: true });
        DB.update({ ['sched/' + k + '/done']: now });
        if (j.kind === 'pulse') { Pulse.send(j.title, j.text); const l = {}; Clock.log(l, 'host', 'Scheduled buzz went out: ' + j.title); DB.update(l); }
        else sendMessage(j.to, j.text, j.title || 'From the host');
      });
    });
  }
  function schedForm() {
    const groups = Object.keys(STORY.groups).filter(g => !scope() || scope().includes(g));
    return panel('Send later', 'a message or a buzz at a set time', `<form id="sf" class="sf">
      <div class="sf-row"><select class="field" id="sk" aria-label="What to send"><option value="msg">Message</option>${ME.role === 'main' ? '<option value="pulse">Buzz every phone</option>' : ''}</select>
        <select class="field" id="sto" aria-label="Who to">${scope() ? '' : '<option value="all">Everyone</option>'}${groups.map(g => `<option value="g:${g}">${esc(STORY.groups[g].name)} (group)</option>`).join('')}${cast().slice().sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name))).map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
      <div class="sf-row"><label class="sf-in">In <input class="field mono" id="smin" type="number" min="1" max="240" value="10" inputmode="numeric" aria-label="Minutes from now"> min</label><span class="mute">or at</span><input class="field mono" id="sat" type="time" aria-label="At a set time"></div>
      <textarea class="field" id="stx" rows="2" placeholder="What should the phones say?"></textarea>
      <div class="row"><button class="btn primary" type="submit">Schedule</button><span class="err" id="se" role="alert"></span></div>
      <p class="mute sf-tip">Faster: press <kbd>Ctrl K</kbd> and type “in 10 min buzz Look up” or “at 8:45 message everyone: last call at the bar”.</p></form>`);
  }
  function schedList(s) {
    const all = Object.entries(s.sched || {}).map(([k, j]) => Object.assign({ k }, j)).filter(j => j && j.at);
    const up = all.filter(j => !j.done).sort((a, b) => a.at - b.at), past = all.filter(j => j.done).sort((a, b) => b.done - a.done).slice(0, 5);
    const what = j => j.kind === 'pulse' ? 'Buzz every phone' : 'Message to ' + G.toLabel(j.to);
    const row = j => `<div class="sys${j.done ? ' sched-done' : ''}"><div style="flex:1;min-width:0"><b>${esc(fmtAt(j.at))} · ${esc(what(j))}</b><small>${esc(j.kind === 'pulse' ? j.title : j.text)}${j.done ? (j.missed ? ' · missed (the main terminal was closed)' : ' · sent') : ' · in ' + Math.max(1, Math.ceil((j.at - Date.now()) / 60000)) + ' min'}</small></div>${j.done ? '' : `<button class="btn small ghost" data-schedx="${esc(j.k)}">Cancel</button>`}</div>`;
    return panel(`Scheduled · ${up.length}`, ME.role === 'main' ? 'this terminal sends them' : "the main host's terminal sends them", (up.map(row).join('') || '<div class="empty">Nothing scheduled.</div>') + (past.length ? `<div class="deck-lbl" style="margin:12px 0 4px">Already gone</div>${past.map(row).join('')}` : ''));
  }

  /* ---------- the command bar (Dec 19): Ctrl+K, K, the Command button, or ⚡ on a phone ----------
     Type what you want in plain words and press Enter:
       give kit 5000 · take 2000 from vivienne · message fbi: meet in the lobby · buzz Look up
       freeze casey · throw out bo · no-show jamie · post as drew: … · jump to the accusation
       in 10 min buzz The lights go out · at 8:45 message everyone: last call
     or just type a name to open that player's panel. Risky ones still ask first. */
  const Cmd = (() => {
    let el = null, list = [], sel = 0;
    const lc = x => String(x || '').toLowerCase().trim();
    const isMain = () => ME.role === 'main';
    function person(word) {
      const w = lc(word).replace(/^@/, ''); if (!w) return null;
      const c = cast(), parts = x => lc(x.name).replace(/^dr\.\s*/, '').split(/\s+/);
      return c.find(x => lc(x.name) === w || x.id === w) || c.find(x => parts(x)[0] === w || parts(x).slice(-1)[0] === w || lc(x.alias) === w)
        || c.find(x => lc(x.name).replace(/^dr\.\s*/, '').startsWith(w)) || (w.length >= 3 ? c.find(x => lc(x.name).includes(w)) : null) || null;
    }
    function target(word) {
      const w = lc(word); if (!w) return null;
      if (/^(everyone|everybody|all|the room|every phone)$/.test(w)) return scope() ? null : 'all';
      const g = Object.keys(STORY.groups).find(k => (!scope() || scope().includes(k)) && (k === w || lc(STORY.groups[k].name) === w || lc(STORY.groups[k].name).startsWith(w) || (w.endsWith('s') && k === w.slice(0, -1)) || ('the ' + lc(STORY.groups[k].name)) === w));
      if (g) return 'g:' + g;
      const p = person(w); return p ? p.id : null;
    }
    function money(who, n, out) {
      const p = person(who), w = p && NW.walletOf(p); if (!w || !n) return;
      const acct = NW.wname(w) === p.name ? p.name : `${p.name} (${NW.wname(w)})`;
      const go = () => { if (!Ask.sure(`${n > 0 ? 'Add' : 'Take'} ${NW.money(Math.abs(n))} ${n > 0 ? 'to' : 'from'} ${NW.wname(w)}?`, go, { title: 'NightBank', ok: n > 0 ? 'Add it' : 'Take it' })) return; grant(w, n); };
      out.push({ label: `${n > 0 ? 'Give' : 'Take'} ${NW.money(Math.abs(n))} ${n > 0 ? 'to' : 'from'} ${acct}`, hint: `the account has ${NW.money(NW.balance(DB.get(), w))}${NW.membersOf(w).length > 1 ? ' · shared by ' + NW.membersOf(w).length + ' people' : ''}`, ic: 'money', run: go });
    }
    /** what typed words could mean, best first */
    function smart(q) {
      const out = []; let m; q = String(q || '').trim(); if (!q) return out;
      if ((m = /^(?:in\s+(\d+)\s*(?:m|mins?|minutes?)?|at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)\s+(.+)$/i.exec(q))) {
        const at = m[1] ? Date.now() + Number(m[1]) * 60000 : atTime(m[2], m[3] || 0, m[4] && m[4].toLowerCase());
        if (at) smart(m[5]).filter(x => x.later).forEach(x => out.push({ label: `At ${fmtAt(at)}: ${x.label}`, hint: 'scheduled · listed on the Messages tab', ic: 'clock', run: () => schedule(at, x.later) }));
        return out;
      }
      if (isMain() && (m = /^(?:buzz|pulse|flash)\b(?:\s+(?:everyone|all|every phone|the room))?\s*[:\-]?\s*(.*)$/i.exec(q))) {
        const title = m[1].trim() || 'Look up.';
        const go = () => { if (!Ask.sure(`Buzz every phone in the room now? Every screen shows “${title}”.`, go, { title: 'Buzz every phone', ok: 'Buzz' })) return; Pulse.send(title); toast('Every phone is buzzing', 'gold'); };
        out.push({ label: `Buzz every phone: “${title}”`, hint: 'every screen flashes', ic: 'pulse', later: { kind: 'pulse', title, text: '' }, run: go });
      }
      if ((m = /^(?:message|msg|tell|text)\s+(.+)$/i.exec(q))) {
        const rest = m[1]; let to = null, text = '';
        const c = /^(.+?)\s*[:\-–]\s*(.*)$/.exec(rest);
        if (c && target(c[1])) { to = target(c[1]); text = c[2]; }
        else { const w = rest.split(/\s+/); for (let n = Math.min(3, w.length); n >= 1 && !to; n--) { const t = target(w.slice(0, n).join(' ')); if (t) { to = t; text = w.slice(n).join(' '); } } }
        text = String(text || '').trim();
        const title = isMain() ? 'From the host' : 'From your handler';
        if (to && text) out.push({ label: `Message ${G.toLabel(to)}: “${text}”`, hint: 'sends now', ic: 'qmsg', later: { kind: 'msg', to, text, title }, run: () => { sendMessage(to, text, title); toast('Sent to ' + G.toLabel(to)); } });
        else if (to) out.push({ label: `Message ${G.toLabel(to)}…`, hint: 'now type the message', ic: 'qmsg', keep: `message ${to === 'all' ? 'everyone' : to.startsWith('g:') ? lc(STORY.groups[to.slice(2)].name) : lc(G.byId(to).name.split(' ')[0])}: ` });
      }
      if (isMain() && ((m = /^(?:give|add|pay)\s+\$?([\d.,]+\s*[kmb]?)\s+to\s+(.+)$/i.exec(q)) || (m = /^(?:give|add|pay)\s+(.+?)\s+\$?([\d.,]+\s*[kmb]?)$/i.exec(q)))) {
        const num = /^[\d.,]/.test(m[1]); money(num ? m[2] : m[1], NW.amount(num ? m[1] : m[2]), out);
      }
      if (isMain() && ((m = /^(?:take|remove|fine|charge|deduct)\s+\$?([\d.,]+\s*[kmb]?)\s+from\s+(.+)$/i.exec(q)) || (m = /^(?:take|fine|charge|deduct)\s+(.+?)\s+\$?([\d.,]+\s*[kmb]?)$/i.exec(q)))) {
        const num = /^[\d.,]/.test(m[1]); money(num ? m[2] : m[1], -NW.amount(num ? m[1] : m[2]), out);
      }
      if (isMain() && (m = /^(un)?freeze\s+(.+)$/i.exec(q))) { const p = person(m[2]), w = p && NW.walletOf(p); if (w) { const fz = NW.frozen(DB.get(), w); out.push({ label: `${fz ? 'Unfreeze' : 'Freeze'} ${p.name}'s account (${NW.wname(w)})`, hint: NW.membersOf(w).length > 1 ? 'a shared account: everyone on it is frozen' : 'they can still receive money', ic: 'money', run: () => fire('data-nwfreeze', w) }); } }
      if (isMain() && (m = /^(?:throw out|throw|kick(?: out)?|eject|let (?:back )?in|readmit)\s+(.+)$/i.exec(q))) { const p = person(m[1]); if (p) out.push({ label: `${NW.isOut(DB.get(), p.id) ? 'Let back in' : 'Throw out'}: ${p.name}`, hint: NW.isOut(DB.get(), p.id) ? 'they get their vote and money back' : 'no vote at the end, money locked', ic: 'people', run: () => fire('data-out', p.id) }); }
      if (isMain() && (m = /^no-?show\s+(.+)$/i.exec(q))) { const p = person(m[1]); if (p) out.push({ label: `${G.noshow(DB.get(), p.id) ? 'Undo no-show' : 'Mark as no-show'}: ${p.name}`, hint: p.role, ic: 'people', run: () => fire('data-noshow', p.id) }); }
      if (isMain() && (m = /^post as\s+(.+?)\s*[:\-]\s*(.+)$/i.exec(q))) {
        const p = person(m[1]), text = m[2].trim();
        if (p) out.push({ label: `Post on Bebbit as ${p.name}: “${text}”`, hint: 'appears under their name on every phone', ic: 'bebbit', run: () => { const u = {}; Bebbit.post(u, { by: p.id, text, plant: true }); Clock.log(u, 'host', `Posted on Bebbit as ${p.name}.`); DB.update(u); toast('Posted as ' + p.name.split(' ')[0]); } });
      }
      return out;
    }
    /** everything else the bar can do, filtered by the typed words */
    function base() {
      const s = DB.get() || {}, r = Clock.read(s), it = [], main = isMain();
      const add = (label, hint, ic, run, kw, keep) => it.push({ label, hint, ic, run, kw, keep });
      if (r.state === 'before' && main) add('Start the night', 'Space', 'clock', () => act('start'), 'begin clock');
      if (r.state === 'live') add('Pause the clock', 'Space', 'clock', () => act('pause'), 'stop hold');
      if (r.state === 'paused') add('Resume the clock', 'Space', 'clock', () => act('resume'), 'continue unpause');
      if (isLive(r)) { add('Add 5 minutes to this phase', '+', 'clock', () => act('add5'), 'more time extend'); add('Take away 1 minute', '−', 'clock', () => act('sub1'), 'less time shorten'); }
      if (main && r.state !== 'over') add('Next phase', 'N', 'clock', () => act('next'), 'advance skip move on');
      if (main && r.i > 0) add('Back one phase', 'B', 'clock', () => act('back'), 'previous');
      if (main) add('Buzz every phone…', 'or type “buzz” and the words', 'pulse', () => act('pulse'), 'pulse flash vibrate alert');
      add('Message…', 'type “message fbi: …”', 'qmsg', null, 'send text tell', 'message ');
      add('Send later…', '“in 10 min buzz …” · “at 8:45 message everyone: …”', 'clock', null, 'schedule timer later delay', 'in 10 min ');
      if (main) add('Give or take money…', '“give kit 5000” · “take 2000 from bo”', 'money', null, 'nightbank cash dollars', 'give ');
      if (main) add('Open the Bebbit wall', 'for the projector', 'go', () => window.open('wall.html', '_blank', 'noopener'), 'screen projector feed tv');
      if (main) add('Open the big screen', 'the vote and the reveal', 'go', () => window.open('reveal.html', '_blank', 'noopener'), 'projector reveal tv');
      const u = UNDO[UNDO.length - 1]; if (u) add(`Undo: ${u.label}`, 'Ctrl Z', 'undo', () => undo(), 'revert oops');
      places().concat([['setup', 'Setup', setupSubs()]]).forEach(([p, l, subs]) => { add(`Go to ${l}`, '', 'go', () => go(p), 'place section open page'); subs.forEach(([v, sl]) => add(`Go to ${sl}`, l, 'go', () => go(p, v), 'section tab open page')); });
      if (main) STORY.phases.forEach((p, i) => add(`Jump to ${p.name}`, `phase ${i + 1} · starts ${hmm(Clock.startOf(s, i))}`, 'clock', () => fire('data-jump', String(i)), 'phase ' + p.short));
      if (main) { add('Print pages', 'evidence, posters, badges', 'go', () => window.open('print.html', '_blank', 'noopener'), 'printing'); add('Host books', 'scripts and cheat cards', 'go', () => window.open('books.html', '_blank', 'noopener'), 'script guide'); }
      add(document.body.classList.contains('ht-private') ? 'Show the screen' : 'Hide the screen', 'P', 'go', () => act('privacy'), 'privacy blur');
      add('Keyboard shortcuts', '?', 'go', () => act('keys'), 'help keys');
      cast().forEach(c => add(c.name, `${c.role} · ${STORY.groups[c.group].name} · open their panel`, 'people', () => { W.id = c.id; W.locked = true; render(); }, [c.alias || '', c.code, c.id, 'player person'].join(' ')));
      return it;
    }
    function build(q) {
      const words = lc(q).split(/\s+/).filter(Boolean);
      if (!words.length) return base().filter(x => !['people'].includes(x.ic) && !/^(Go to|Jump to|Print|Host books|Keyboard)/.test(x.label)).slice(0, 10);
      const hay = x => lc(x.label + ' ' + (x.kw || '') + ' ' + (x.hint || ''));
      const b = base().filter(x => words.every(w => hay(x).includes(w)));
      b.sort((a, c) => (lc(c.label).startsWith(words[0]) ? 1 : 0) - (lc(a.label).startsWith(words[0]) ? 1 : 0));
      return smart(q).concat(b).slice(0, 10);
    }
    const IC = () => ({ go: I('<path d="M5 12h13M13 6l6 6-6 6"/>'), clock: ICON.tonight, pulse: TICON.pulse, qmsg: ICON.messages, money: I('<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/>'), people: ICON.people, bebbit: ICON.bebbit, undo: TICON.undo });
    function draw() {
      const box = el.querySelector('.cmdk-list'), ic = IC();
      box.innerHTML = list.map((x, i) => `<button type="button" class="cmdk-it${i === sel ? ' on' : ''}" data-ci="${i}" role="option" aria-selected="${i === sel}">${ic[x.ic] || ic.go}<span><b>${esc(x.label)}</b>${x.hint ? `<small>${esc(x.hint)}</small>` : ''}</span>${i === sel ? '<kbd>Enter</kbd>' : ''}</button>`).join('')
        || `<div class="cmdk-none">No match. Try ${isMain() ? '“give kit 5000”, “message fbi: …”, “buzz Look up”, “freeze casey”, “in 10 min buzz”' : '“message ' + esc(STORY.groups[(scope() || ['fbi'])[0]].name.toLowerCase()) + ': …”, “in 10 min message …”, “pause”'}, or a player’s name.</div>`;
      const on = box.querySelector('.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    }
    function refresh() { list = build(el.querySelector('input').value); sel = 0; draw(); }
    function choose(i) {
      const x = list[i]; if (!x) return;
      if (!x.run && x.keep) { const inp = el.querySelector('input'); inp.value = x.keep; inp.focus(); return refresh(); }
      close(); setTimeout(() => { try { x.run(); } catch (e) { console.error(e); toast("That didn't work", 'warn'); } render(); }, 0);
    }
    function open(pre) {
      if (!ME) return;
      if (el) { el.querySelector('input').focus(); return; }
      el = document.createElement('div'); el.className = 'cmdk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Command bar');
      el.innerHTML = `<div class="cmdk-box"><div class="cmdk-in">${TICON.cmd}<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="Type a command or a name…" aria-label="Command"><kbd>Esc</kbd></div>
        <div class="cmdk-list" role="listbox"></div>
        <div class="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> choose</span><span><kbd>Enter</kbd> run</span><span class="cmdk-ex">${isMain() ? '“give kit 5000” · “message fbi: …” · “in 10 min buzz”' : '“message your group: …” · “in 10 min message …”'}</span></div></div>`;
      document.body.appendChild(el);
      const inp = el.querySelector('input'); inp.value = pre || '';
      inp.addEventListener('input', refresh);
      inp.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(list.length - 1, sel + 1); draw(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
        else if (e.key === 'Enter') { e.preventDefault(); choose(sel); }
        else if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'Tab' && list[sel] && list[sel].keep) { e.preventDefault(); choose(sel); }
      });
      el.addEventListener('click', e => { const b = e.target.closest('[data-ci]'); if (b) return choose(Number(b.dataset.ci)); if (e.target === el) close(); });
      refresh(); setTimeout(() => { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }, 0);
    }
    function close() { if (el) { el.remove(); el = null; } }
    return { open, close, isOpen: () => !!el, build };
  })();

  /* every button and every shortcut ends up here */
  function act(a) {
    const s = DB.get(), r = Clock.read(s);
    if (a === 'start') { if (r.state !== 'before' || ME.role !== 'main') return; Clock.start(0); toast('The night has started', 'gold'); }
    else if (a === 'pause') { if (r.state !== 'live') return; Clock.pause(); toast('Clock paused', 'warn'); }
    else if (a === 'resume') { if (r.state !== 'paused') return; Clock.resume(); toast('Clock running'); }
    else if (a === 'pulse') { Ask.input('Buzz every phone in the room: every screen flashes with these words (and Android phones vibrate). Leave blank for "Look up."', '', v => { Pulse.send(String(v).trim() || 'Look up.'); toast('Every phone is buzzing', 'gold'); }, { title: 'Buzz every phone', ok: 'Buzz' }); }
    else if (a === 'add5') { if (!isLive(r)) return; Clock.add(5); toast('+5 minutes on this phase'); }
    else if (a === 'sub1') { if (!isLive(r)) return; Clock.add(-1); toast('−1 minute on this phase'); }
    else if (a === 'next') { if (ME.role !== 'main' || r.state === 'over') return; const nx = STORY.phases[Math.max(-1, r.i) + 1]; if (Ask.sure(nx ? `Move to "${nx.name}" now?` : 'End the night now?', () => act('next'), { title: 'The clock', ok: nx ? 'Move on' : 'End the night' })) { Clock.start(Math.max(-1, r.i) + 1); } }
    else if (a === 'back') { if (ME.role !== 'main' || !(r.i > 0)) return; if (Ask.sure('Go back and restart the previous phase? Its cues will be sent again.', () => act('back'), { title: 'The clock', ok: 'Go back' })) Clock.start(r.i - 1); }
    else if (a === 'coatclear') {
      if (ME.role !== 'main') return;
      if (Ask.sure("Clear all sidequest progress, winners, Cliff's prize money and post, and oddities found? RSVPs and everything else stay.", () => act('coatclear'), { title: 'Clear test data', ok: 'Clear it' })) {
        const s = DB.fresh(), u = { huntp: null, hunt: null, 'setup/coatTest': null };
        Object.entries((s.nw || {}).tx || {}).forEach(([k, x]) => { if (x && x.from === 'cliff') u['nw/tx/' + k] = null; });
        Object.entries((s.beb || {}).posts || {}).forEach(([k, p]) => { if (p && p.by === 'cliff' && /^COAT FOUND/.test(p.text || '')) u['beb/posts/' + k] = null; });
        Clock.log(u, 'host', 'Cleared the sidequest and oddity test data.'); DB.update(u); toast('Sidequest test data cleared');
      }
    }
    else if (a === 'reset') { if (Ask.sure('Reset the whole night on this computer? This clears the clock, messages and sign-ins.', () => act('reset'), { title: 'Reset', ok: 'Reset everything', danger: true })) { DB.reset(); toast('The night was reset'); } }
    else if (a === 'fbibonus') { const u = { 'fbi/bonus': ((s.fbi && s.fbi.bonus) || 0) + 1 }; Clock.log(u, 'host', 'Gave the FBI one extra lookup.'); DB.update(u); toast('The FBI got one extra lookup'); }
    else if (a === 'wclose') { W.id = null; render(); }
    else if (a === 'wlock') { W.locked = !W.locked; render(); toast(W.locked ? 'Watching only' : 'You control their phone now', W.locked ? '' : 'warn'); }
    else if (a === 'start-ask') { if (r.state !== 'before' || ME.role !== 'main') return; if (Ask.sure('Start the night now? The clock starts and the first cues go to phones.', () => act('start-ask'), { title: 'The clock', ok: 'Start the night' })) act('start'); }
    else if (a === 'sched') { go('messages'); setTimeout(() => { const f = $('#stx'); if (f) f.focus(); }, 50); }
    else if (a === 'wall') window.open('wall.html', '_blank', 'noopener');
    else if (a === 'bigscreen') window.open('reveal.html', '_blank', 'noopener');
    else if (a === 'cmd') Cmd.open();
    else if (a === 'qmsg') Cmd.open('message ');
    else if (a === 'undo') undo();
    else if (a === 'privacy') setPrivate(!document.body.classList.contains('ht-private'));
    else if (a === 'keys') { const k = $('#keys'); if (k.hidden) { k.innerHTML = keysSheet(); k.hidden = false; } else k.hidden = true; }
    else if (a === 'signout') { try { localStorage.removeItem('vh:keephost'); } catch (e) { } Session.signOut(); ME = null; login(); }
  }

  function hostClick(e) {
    if (!ME || Ask.isOpen()) return;
    if (e.target.closest && e.target.closest('.cmdk')) return;
    const q = sel => e.target.closest(sel);
    let t;
    if (e.target.id === 'keys') { $('#keys').hidden = true; return; }
    if (typeof Games !== 'undefined' && Games.hostClick(e, toast)) return;
    if ((t = q('[data-watch]'))) { W.id = W.id === t.dataset.watch ? null : t.dataset.watch; W.locked = true; return render(); }
    if ((t = q('[data-wtype]'))) { W.type = t.dataset.wtype; return render(); }
    if ((t = q('[data-wmsg]'))) { const id = t.dataset.wmsg; return Ask.input(`A message to ${nm(id)}'s phone.`, '', v => { if (!v.trim()) return; sendMessage(id, v.trim(), ME.role === 'main' ? 'From the host' : 'From your handler'); toast('Sent to ' + first(id)); }, { title: 'Message', ok: 'Send' }); }
    if ((t = q('[data-wpost]'))) {
      const id = t.dataset.wpost;
      return Ask.input(`Post on Bebbit as ${nm(id)}. It appears under their name on every phone.`, '', v => { if (!v.trim()) return; const u = {}; Bebbit.post(u, { by: id, text: v.trim(), plant: true }); Clock.log(u, 'host', `Posted on Bebbit as ${nm(id)}.`); DB.update(u); toast('Posted as ' + first(id)); }, { title: 'Post as them', ok: 'Post' });
    }
    if ((t = q('[data-vote]'))) return voteAct(t.dataset.vote);
    if ((t = q('[data-rv-step]'))) { const i = Number(t.dataset.rvStep); Reveal.go(i < 0 ? null : i); return toast(i < 0 ? 'Reveal cleared' : 'Slide ' + (i + 1)); }
    if ((t = q('[data-paper]'))) {
      const a = t.dataset.paper, s = DB.get();
      if (a === 'reopen') { DB.update({ 'news/closed': null }); return toast('The site is open again'); }
      if (a === 'close' && !Ask.sure('End the night? Every phone switches to the morning paper and the rest of the site closes. You can reopen it.', () => hostClick(e), { title: 'The morning paper', ok: 'Print the paper' })) return;
      const u = { news: composePaper(s) }; Clock.log(u, 'host', a === 'refresh' ? 'Rewrote the morning paper.' : 'Ended the night: the morning paper is out and the site is closed.');
      DB.update(u); return toast(a === 'refresh' ? 'Paper rewritten' : 'The paper is out');
    }
    if ((t = q('[data-rv-ov]'))) { const [k, v] = t.dataset.rvOv.split(':'); DB.update({ ['reveal/override/' + k]: v === 'auto' ? null : v === 'win' }); return toast('Result updated'); }
    if ((t = q('[data-filter]'))) { filter = t.dataset.filter; if (t.dataset.tab) { sub.people = 'all'; tab = t.dataset.tab; pulse('enter', 600); } $('#p0') && ($('#p0')._html = null); return render(); }
    if ((t = q('[data-sub]'))) { const [p, v] = t.dataset.sub.split(':'); return go(p, v); }
    if ((t = q('[data-nf]'))) { nf.type = t.dataset.nf; return render(); }
    if ((t = q('[data-tab]'))) return go(t.dataset.tab);
    if ((t = q('[data-bpin]'))) { const id = t.dataset.bpin, cur = (DB.get().wall || {}).pin, on = !(cur && cur.id === id && Date.now() - cur.at < 60000), u = { 'wall/pin': on ? { id, at: Date.now() } : null }; Clock.log(u, 'host', on ? 'Put a Bebbit post on the wall.' : 'Took a post off the wall.'); DB.update(u); return toast(on ? 'On the Bebbit wall for a minute' : 'Off the wall'); }
    if ((t = q('[data-schedx]'))) { const k = t.dataset.schedx, j = ((DB.get().sched || {})[k]) || {}, u = { ['sched/' + k]: null }; Clock.log(u, 'host', `Cancelled a scheduled ${j.kind === 'pulse' ? 'buzz' : 'message'} (${fmtAt(j.at)}).`); DB.update(u); return toast('Cancelled'); }
    if ((t = q('[data-jump]'))) { const i = Number(t.dataset.jump), r = Clock.read(DB.get()); if (i === r.i && isLive(r)) return; if (Ask.sure(`Jump to "${STORY.phases[i].name}" and start it now?`, () => hostClick(e), { title: 'The clock', ok: 'Jump there' })) Clock.start(i); return; }
    if ((t = q('[data-cue]'))) { const [i, j] = t.dataset.cue.split(':').map(Number), u = {}; Clock.cue(u, STORY.phases[i], j); DB.update(u); return toast('Cue sent'); }
    if ((t = q('[data-clue]'))) { const n = t.dataset.clue, s = DB.get(), on = !(s.clues && s.clues[n]); DB.update({ ['clues/' + n]: on ? { at: Date.now() } : null }); return toast(`${n} ${on ? 'marked found' : 'unmarked'}`); }
    if ((t = q('[data-noshow]'))) { const id = t.dataset.noshow, on = !G.noshow(DB.get(), id), u = { ['cast/' + id + '/noshow']: on ? true : null }; Clock.log(u, 'host', G.byId(id).name + (on ? ' marked no-show.' : ' is back (no-show undone).')); DB.update(u); return toast(G.byId(id).name + (on ? ' marked no-show' : ' is back')); }
    if ((t = q('[data-nwgrant]'))) {
      const w = t.dataset.nwgrant;
      return Ask.input(`How much should go into ${NW.wname(w)}? Type a minus sign to take money out (for example -5000, or 2.5M).`, '10000', v => {
      const neg = /^\s*-/.test(v), amt = (neg ? -1 : 1) * NW.amount(String(v).replace(/^\s*-/, ''));
      if (!amt) return toast('No change: that amount wasn\'t a number', 'warn');
      grant(w, amt);
      }, { title: 'NightBank', ok: 'Apply' });
    }
    if ((t = q('[data-nwfreeze]'))) {
      const w = t.dataset.nwfreeze, s = DB.fresh(), fz = NW.frozen(s, w), u = {};
      if (!fz && !Ask.sure(`Freeze ${NW.wname(w)}? They can still receive money, but can't send, bid, bet or borrow.`, () => hostClick(e), { title: 'NightBank', ok: 'Freeze', danger: true })) return;
      if (fz) NW.unfreeze(u, w, 'host'); else NW.freeze(u, w, 'host', null);
      DB.update(u); return toast(`${NW.wname(w)} ${fz ? 'unfrozen' : 'frozen'}`);
    }
    if ((t = q('[data-csmode]'))) {
      const m = t.dataset.csmode, u = { 'nw/casinoMode': m === 'auto' ? null : m };
      Clock.log(u, 'host', m === 'auto' ? 'The casino follows the clock again.' : `Casino forced ${m}.`);
      if (m !== 'auto') u['feed/' + uid('m')] = { to: ['all'], title: 'The Saint-Clair Casino', text: m === 'open' ? 'The tables are open. Find the Casino in your bank tab.' : 'The tables are closed for now.', at: Date.now(), kind: 'msg' };
      DB.update(u); return toast(m === 'auto' ? 'Casino follows the clock' : `Casino ${m}`);
    }
    if ((t = q('[data-nwfast]'))) { const w = t.dataset.nwfast, u = {}; NW.arriveNow(u, w); DB.update(u); return toast(`${NW.wname(w)}: freed-up money arrived`); }
    if ((t = q('[data-out]'))) {
      const id = t.dataset.out, c = G.byId(id), on = !NW.isOut(DB.get(), id);
      if (on && ((STORY.vote || {}).untouchable || []).includes(id)) return toast(`${c.name} can't be thrown out. Nobody can find who invited him, so nobody can uninvite him.`);
      if (on && !Ask.sure(`Throw ${c.name} out of the gala? They won't get a vote at the end, and they can't move money for the rest of the night.`, () => hostClick(e), { title: 'Thrown out', ok: 'Throw out', danger: true })) return;
      const u = { ['cast/' + id + '/out']: on ? { at: Date.now() } : null };
      u['feed/' + uid('m')] = { to: [id], title: on ? 'Thrown out' : 'Welcome back', text: on ? "You've been thrown out of the gala. You won't get a vote at the end, and your NightBank is locked for the rest of the night. Stay in character." : "You're back in the gala. Your vote and your NightBank are restored.", at: Date.now(), kind: 'msg' };
      Clock.log(u, 'host', `${c.name} ${on ? 'was thrown out of the gala' : 'was let back in'}.`);
      DB.update(u); return toast(`${c.name} ${on ? 'thrown out' : 'let back in'}`);
    }
    if ((t = q('[data-rvshow]'))) { rv.show = t.dataset.rvshow; $('#p1')._html = null; return render(); }
    if ((t = q('[data-rvmail]'))) {
      const [key, kind] = t.dataset.rvmail.split('|'), [id, plus] = key.split(':'), s = DB.get(), r0 = (s.rsvp || {})[id]; if (!r0) return;
      const who = plus ? r0.plus : r0, ch = chOf(who.cast); if (!ch || !who.email) return;
      const m = mail(s, who, ch, kind), base = 'rsvp/' + id + (plus ? '/plus' : '') + '/invite';
      DB.update(Object.assign(kind === 'invite' ? { [base + '/sent']: Date.now() } : { [base + '/reminders']: (who.invite && who.invite.reminders || []).concat([Date.now()]) }, { [guestPath(ch)]: String(who.first || '').trim().slice(0, 40) || null }));
      location.href = 'mailto:' + encodeURIComponent(who.email) + '?subject=' + encodeURIComponent(m.subject) + '&body=' + encodeURIComponent(m.body);
      return toast(kind === 'invite' ? 'Invite opened in your email' : 'Reminder opened in your email');
    }
    if ((t = q('[data-rvlink]'))) { navigator.clipboard && navigator.clipboard.writeText(t.dataset.rvlink); return toast('Personal link copied'); }
    if ((t = q('[data-rvbulk]'))) {
      const s = DB.get(), want = t.dataset.rvbulk, people = [];
      Object.entries(s.rsvp || {}).forEach(([id, r]) => { if (r.archived || r.reply === 'no') return; [[r, ''], [r.plus, ':plus']].forEach(([w, k]) => { if (!w || !w.cast || !w.email || !chOf(w.cast)) return; const st = stage(s, chOf(w.cast)); if (want === 'unaccepted' ? !['accepted', 'ready'].includes(st) : st === 'accepted') people.push([id + k, w]); }); });
      if (!people.length) return toast(want === 'unaccepted' ? 'Everyone cast has accepted' : 'Everyone who accepted has read their file');
      const u = {}; people.forEach(([key, w]) => { const [id, plus] = key.split(':'); u['rsvp/' + id + (plus ? '/plus' : '') + '/invite/reminders'] = (w.invite && w.invite.reminders || []).concat([Date.now()]); }); DB.update(u);
      const I = CONFIG.INVITE || {}, body = want === 'unaccepted'
        ? `Hi everyone,\n\nYour character for ${CONFIG.TITLE} is waiting for you. Open the personal link in your casting email to meet them, choose your character's pronouns, and accept (or ask for a different part).\n\nCan't find the email? Reply to this one and I'll resend it.\n\nWhen: ${I.DATE || ''}\nWhere: ${I.PLACE || ''}\n\n${I.HOST || ''}`
        : `Hi everyone,\n\nThanks for accepting your characters! Before the night, open your file (the "My file" tab) and read it: your backstory, secrets, goals and who to find are all in there.\n\n${SITE}app.html?tab=me\n\nWhen: ${I.DATE || ''}\nWhere: ${I.PLACE || ''}\n\n${I.HOST || ''}`;
      location.href = 'mailto:?bcc=' + encodeURIComponent(people.map(([, w]) => w.email).join(',')) + '&subject=' + encodeURIComponent(`${CONFIG.TITLE}: ${want === 'unaccepted' ? 'your character is waiting' : 'read your file before the night'}`) + '&body=' + encodeURIComponent(body);
      return toast(`Reminder for ${people.length} opened in your email`);
    }
    /* casting by Claude: assign the chosen character to a guest waiting in the queue (once, ever) */
    if ((t = q('[data-cqassign]'))) {
      const key = t.dataset.cqassign, [id, plus] = key.split(':'), s = DB.fresh(), r0 = (s.rsvp || {})[id];
      const sel = document.querySelector(`[data-cqpick="${key}"]`), ch = cqPick[key] || (sel && sel.value);
      if (!r0 || !autoOn(r0)) return toast('That reply is no longer waiting', 'warn');
      if (!ch || !G.byId(ch)) return toast('Choose a character first', 'warn');
      if (takenMap(s)[ch]) return toast(`${G.byId(ch).name} was just taken. Choose another.`, 'warn');
      const who = plus ? r0.plus : r0, already = plus ? (r0.plus.cast || r0.auto.pcast) : (r0.cast || r0.auto.cast);
      if (already) return toast('Already cast. Claude casts each guest only once.', 'warn');
      const u = { ['rsvp/' + id + (plus ? '/plus' : '') + '/cast']: ch, ['rsvp/' + id + '/auto/' + (plus ? 'pcast' : 'cast')]: { ch, at: Date.now() } };
      u[guestPath(G.byId(ch))] = String(who.first || '').trim().slice(0, 40) || null;
      tellGuest(u, Object.assign({ id }, r0), !!plus, ch);
      Clock.log(u, 'host', `Claude cast ${who.first} ${who.last} as ${G.byId(ch).name}.`);
      /* only say it worked once the database has accepted it (Dec 14: a refused save used to look like a success) */
      t.disabled = true;
      return Promise.resolve(DB.update(u)).then(ok => {
        t.disabled = false;
        if (ok === false) return toast(`Couldn't save ${who.first}'s casting: the database refused it. Nothing changed. (Are the latest database rules published?)`, 'bad');
        delete cqPick[key]; toast(`${who.first} is now ${G.byId(ch).name}`);
      });
    }
    if ((t = q('[data-rvarch]'))) {
      const id = t.dataset.rvarch, r0 = DB.get().rsvp[id], on = !r0.archived, u = { ['rsvp/' + id + '/archived']: on ? Date.now() : null };
      Clock.log(u, 'host', `RSVP from ${r0.first} ${r0.last} ${on ? 'archived' : 'restored'}.`); DB.update(u); return toast(on ? 'Archived (not deleted)' : 'Restored');
    }
    if (q('[data-act="rvcsv"]')) return rsvpCSV();
    if ((t = q('[data-bshow]'))) { hb.show = t.dataset.bshow; return render(); }
    if ((t = q('[data-bkeep]'))) {
      const id = t.dataset.bkeep, p = DB.get().beb.posts[id], u = { ['beb/posts/' + id + '/keep']: true };
      Clock.log(u, 'host', 'Showed a Bebbit post again (it had been hidden by downvotes): ' + Bebbit.shown(Bebbit.who(p.by)) + '.');
      DB.update(u); toast('Post is visible to everyone again'); return render();
    }
    if ((t = q('[data-bdel]'))) {
      const id = t.dataset.bdel, p = DB.get().beb.posts[id], u = {};
      u['beb/posts/' + id + '/deleted'] = p.deleted ? null : { by: 'host', at: Date.now() };
      Clock.log(u, 'host', (p.deleted ? 'Restored' : 'Removed') + ' a Bebbit post by ' + Bebbit.shown(Bebbit.who(p.by)) + '.');
      DB.update(u); return toast(p.deleted ? 'Post restored' : 'Post removed');
    }
    if ((t = q('[data-act="bunphoto"]'))) { hb.photo = null; $('#p1')._html = null; return render(); }
    if ((t = q('[data-asknote]'))) { const k = t.dataset.asknote, n = (DB.get().asks || {})[k]; if (n) DB.update({ ['asks/' + k + '/done']: n.done ? null : Date.now() }); return; }
    if ((t = q('[data-msg]'))) { W.id = null; go('messages'); const m = $('#mto'); if (m) { m.value = t.dataset.msg; $('#mtx').focus(); } return; }
    if ((t = q('[data-act]'))) act(t.dataset.act);
  }
  document.addEventListener('click', hostClick);

  /* keyboard: never while typing in a box */
  document.addEventListener('keydown', e => {
    if (!ME || !$('#wrap')) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); return Cmd.open(); }
    if (Cmd.isOpen()) return;
    const el = e.target, typing = el.closest && el.closest('input, textarea, select, [contenteditable]');
    if (typing) {
      if (e.key === 'Escape') el.blur();
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && el.id === 'mtx') { e.preventDefault(); $('#mf').requestSubmit(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'z' || e.key === 'Z') && !Ask.isOpen()) { e.preventDefault(); return undo(); }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key, tabs = tabList(), r = Clock.read(DB.get());
    /* P works first, and while the screen is hidden every other key is ignored */
    if (k === 'p' || k === 'P') { e.preventDefault(); return act('privacy'); }
    if (document.body.classList.contains('ht-private')) return;
    if (k === 'Escape') { if (!$('#keys').hidden) { $('#keys').hidden = true; return; } if (W.id) { W.id = null; render(); } return; }
    if (/^[1-9]$/.test(k) && order()[Number(k) - 1]) { e.preventDefault(); return go(order()[Number(k) - 1]); }
    if (k === 'k' || k === 'K') { e.preventDefault(); return Cmd.open(); }
    if (k === ' ') { e.preventDefault(); if (r.state === 'live') act('pause'); else if (r.state === 'paused') act('resume'); else if (r.state === 'before' && ME.role === 'main' && !Ask.isOpen()) Ask.sure('Start the night now?', () => act('start'), { title: 'The clock', ok: 'Start the night' }); return; }
    if (k === '+' || k === '=' || e.code === 'Equal' || e.code === 'NumpadAdd') return act('add5');
    if (k === '-' || k === '_' || e.code === 'Minus' || e.code === 'NumpadSubtract') return act('sub1');
    if (k === 'n' || k === 'N') return act('next');
    if (k === 'b' || k === 'B') return act('back');
    if (k === '?') return act('keys');
    if (k === 'm' || k === 'M') { e.preventDefault(); return Cmd.open('message '); }
    if (k === '/') { e.preventDefault(); return Cmd.open(); }
  });

  document.addEventListener('input', e => {
    if (e.target.id === 'btx') hb.text = e.target.value;
    if (e.target.id === 'pq') { pq = e.target.value; render(); }
    if (e.target.id === 'wq') { W.q = e.target.value; render(); }
    if (e.target.id === 'rvq') { rv.q = e.target.value; render(); }
  });
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'bas') { hb.as = t.value; return; }
    if (t.matches('[data-rvcast]')) {
      /* cast a guest who replied as a character (the code word goes on their printed invitation) */
      const [id, plus] = t.dataset.rvcast.split(':'), ch = t.value || null, r0 = (DB.get().rsvp || {})[id], who = plus ? r0.plus : r0, u = { ['rsvp/' + id + (plus ? '/plus' : '') + '/cast']: ch };
      /* the invitation greets the guest by name before it reveals the character */
      if (ch) u[guestPath(chOf(ch))] = String(who.first || '').trim().slice(0, 40) || null;
      /* a guest who opted in to casting by Claude sees the change on their reply card too */
      tellGuest(u, Object.assign({ id }, r0), !!plus, ch);
      Clock.log(u, 'host', ch ? `Cast ${who.first} ${who.last} as ${chOf(ch).name}.` : `Uncast ${who.first} ${who.last}.`);
      return Promise.resolve(DB.update(u)).then(ok => ok === false ? toast(`Couldn't save the casting: the database refused it. Nothing changed. (Are the latest database rules published?)`, 'bad') : toast(ch ? `Cast as ${chOf(ch).name}` : 'Casting cleared'));
    }
    if (t.matches('[data-cqpick]')) { cqPick[t.dataset.cqpick] = t.value; return; }
    if (t.id === 'bph') { const f = t.files && t.files[0]; if (f) Bebbit.shrink(f).then(src => { hb.photo = src; hb.err = ''; }).catch(err => { hb.err = err.message; }).then(() => { $('#p1')._html = null; document.activeElement.blur(); render(); }); return; }
    if (t.matches('[data-todo]')) DB.update({ ['todo/' + t.dataset.todo]: t.checked ? true : null });
    else if (t.matches('[data-len]')) { const v = Math.round(Number(t.value)); if (v >= 1 && v <= 120) { DB.update({ ['setup/len/' + t.dataset.len]: v }); toast('Phase length saved'); } }
    else if (t.matches('[data-set="merge"]')) {
      /* merge or split the two handler jobs (main host only); both co-hosts' terminals and books follow at once */
      const on = t.checked, u = { 'setup/merge': on || null };
      Clock.log(u, 'host', on ? 'Merged the two handler jobs: either handler code now runs every handler group.' : 'Split the handler jobs again.');
      DB.update(u); toast(on ? 'Handlers merged' : 'Handlers split');
    }
    else if (t.matches('[data-set="coattest"]')) { const u = { 'setup/coatTest': t.checked || null }; Clock.log(u, 'host', t.checked ? "Opened Cliff's Coat for testing." : "Closed Cliff's Coat testing."); DB.update(u); toast(t.checked ? "Cliff's Coat open for testing" : "Cliff's Coat back on the clock"); }
    else if (t.matches('[data-set="auto"]')) { DB.update({ 'setup/auto': t.checked }); toast(t.checked ? 'Auto-advance on' : 'Auto-advance off'); }
    else if (t.matches('[data-set="speed"]')) {
      /* keep the game clock where it is when the speed changes mid-phase */
      const s = DB.fresh(), k = Clock.speed(s) / Number(t.value), c = s.clock, u = { 'setup/speed': Number(t.value) };
      if (c && c.i >= 0 && c.i < STORY.phases.length) { const at = c.paused ? c.pausedAt : Date.now(); u['clock/len'] = c.len * k; u['clock/startedAt'] = at - (at - c.startedAt) * k; }
      DB.update(u); toast(Number(t.value) > 1 ? `Test speed ×${t.value}` : 'Real-time clock');
    }
    else if (t.matches('[data-set="jump"]') && t.value !== '') { const i = Number(t.value); t.value = ''; Ask.sure('Jump to "' + STORY.phases[i].name + '" and start it now?', () => Clock.start(i), { title: 'The clock', ok: 'Jump there' }); }
  });
  document.addEventListener('submit', e => {
    if (e.target.id === 'sf') {
      e.preventDefault();
      const kind = $('#sk').value, text = $('#stx').value.trim(), hm = $('#sat').value, min = Number($('#smin').value);
      if (kind === 'msg' && !text) { $('#se').textContent = 'Write the message first.'; return; }
      const at = hm ? atTime(hm.split(':')[0], hm.split(':')[1], null, true) : Date.now() + (min > 0 ? min : 10) * 60000;
      schedule(at, kind === 'pulse' ? { kind, title: text || 'Look up.', text: '' } : { kind, to: $('#sto').value, text, title: ME.role === 'main' ? 'From the host' : 'From your handler' });
      $('#stx').value = ''; $('#sat').value = ''; $('#se').textContent = ''; return;
    }
    if (e.target.id === 'bf') {
      e.preventDefault();
      hb.text = $('#btx').value.trim(); hb.as = $('#bas').value;
      if (!hb.text && !hb.photo) { hb.err = 'Write something or add a photo.'; $('#p1')._html = null; document.activeElement.blur(); return render(); }
      const u = {}; Bebbit.post(u, { by: hb.as, text: hb.text, photo: hb.photo, plant: true });
      hb.err = DB.update(u) ? '' : "Couldn't save. The photo may be too large for this test computer.";
      if (!hb.err) { hb.text = ''; hb.photo = null; toast('Posted to Bebbit'); }
      $('#p1')._html = null; document.activeElement.blur(); return render();
    }
    if (e.target.id === 'qf') {
      e.preventDefault();
      const text = $('#qtx').value.trim(); if (!text) return $('#qtx').focus();
      const to = $('#qto').value;
      sendMessage(to, text, ME.role === 'main' ? 'From the host' : 'From your handler');
      $('#qtx').value = ''; return toast('Sent to ' + G.toLabel(to));
    }
    if (e.target.id !== 'mf') return;
    e.preventDefault();
    const text = $('#mtx').value.trim();
    if (!text) { $('#me').textContent = 'Write a message first.'; return; }
    sendMessage($('#mto').value, text, ME.role === 'main' ? 'From the host' : 'From your handler');
    $('#mtx').value = ''; $('#me').textContent = ''; toast('Sent to ' + G.toLabel($('#mto').value));
  });

  if (ME) shell(); else login();
  /* a pop-up when a player sends a note (not for notes already there when the terminal opened) */
  let seenNotes = null;
  DB.on(s => { const ks = Object.keys((s && s.asks) || {}); if (seenNotes) ks.filter(k => !seenNotes.has(k)).forEach(k => { const n = s.asks[k], c = n && G.byId(n.from); if (c && G.touches([n.from], scope())) toast('Note from ' + c.name + ': ' + String(n.text).slice(0, 80), 'gold'); }); seenNotes = new Set(ks); });
  /* one-time tidy-up (Nov 26): change-request notes saved publicly before today move to the private
     spot (changereq/{id}); the profile keeps only that they asked */
  let tidied = false;
  DB.loaded().then(() => { if (tidied || !ME || ME.role !== 'main') return; tidied = true; const s = DB.get(), u = {};
    Object.entries(s.players || {}).forEach(([id, p]) => { const c = p && p.profile && p.profile.change; if (c && c.note) { u['changereq/' + id] = { note: c.note, at: c.at || Date.now() }; u['players/' + id + '/profile/change/note'] = null; } });
    if (Object.keys(u).length) DB.update(u); });
  DB.on(s => { quiet(() => Handlers.apply(s)); render(s); });
  /* only the main host's terminal runs the clock, so two host screens never send a cue twice */
  /* Dec 23 (stress test): two main-host consoles open at once both ran the clock and doubled the automatic posts and
     notices. Now one console leads (clockLeader = { tab, at }, renewed every 2 seconds); the others stand by and take
     over within 6 seconds if it closes. Automatic posts and notices also have fixed ids now, as a second guard. */
  const TAB = uid('tab'); let leadAt = 0;
  function leading() {
    const L = (DB.get() || {}).clockLeader, now = Date.now(), mine = !L || L.tab === TAB || now - (L.at || 0) > 6000;
    if (mine && now - leadAt > 2000) { leadAt = now; quiet(() => DB.update({ clockLeader: { tab: TAB, at: now } })); }
    return mine;
  }
  setInterval(() => { if (ME) { syncSeats(DB.get() || {}); if (ME.role === 'main' && leading()) quiet(() => { Clock.tick(); if (typeof Vote !== 'undefined' && Vote.publish) Vote.publish(DB.get()); fireDue(); }); render(); } }, 500);
})();
