/* =====================================================================
   THE VANISHING HOUR — shared engine.
   Live sync, the game clock, cues, and small helpers.
   Every page (doors, player app, host page) loads this file.
   ===================================================================== */

/* ---------- small helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
/* pronoun tags in the story text ({charlie:he}, {vivienne:her} ...) are filled in here, as anything is shown (see Pron.fill) */
let PRON_FILL = null;
const esc = s => { s = String(s ?? ''); if (PRON_FILL && s.indexOf('{') >= 0) s = PRON_FILL(s); return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); };
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/** the copyright line on every page and printout (Jacob, Nov 25) */
const COPYRIGHT = '© 2026 Jacob Frederick. All rights reserved.';
const normCode = s => String(s || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
/* sort people by name, ignoring a title ("Dr. Ari Castellane" files under A) */
const nameKey = n => String(n || '').replace(/^(Dr|Mr|Ms|Mrs)\.\s+/, '');
const initials = n => String(n).replace(/^Dr\.\s+/, '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const wallTime = ts => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const mmss = ms => { if (!isFinite(ms)) return '--:--'; const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const hmm = min => { min = Math.max(0, Math.floor(min)); return Math.floor(min / 60) + ':' + String(min % 60).padStart(2, '0'); };
const ROOT = window.ROOT || '';
/** Replace an element's HTML only when it actually changed (keeps typing and scrolling stable). */
function patch(el, html) { if (!el) return false; if (el._html !== html) { el._html = html; el.innerHTML = html; return true; } return false; }
function setPath(obj, path, val) {
  const parts = path.split('/'); let o = obj;
  for (let i = 0; i < parts.length - 1; i++) { if (typeof o[parts[i]] !== 'object' || o[parts[i]] === null) o[parts[i]] = {}; o = o[parts[i]]; }
  const k = parts[parts.length - 1];
  if (val === null || val === undefined) delete o[k]; else o[k] = JSON.parse(JSON.stringify(val));
}

const clone = v => v == null ? null : JSON.parse(JSON.stringify(v));
function getPath(obj, path) { let o = obj; for (const k of String(path).split('/')) { if (o == null || typeof o !== 'object') return undefined; o = o[k]; } return o; }

/* ---------- the cast ---------- */
const G = {
  byId: id => STORY.characters.find(c => c.id === id),
  byCode: code => STORY.characters.find(c => normCode(c.code) === normCode(code)),
  hostByCode: code => STORY.hosts.find(h => normCode(h.code) === normCode(code)),
  door: ch => STORY.groups[ch.group].door,
  /** Does a cue or message addressed "to" reach this character? */
  hits(to, ch) { return [].concat(to || []).some(t => t === 'all' || t === ch.id || t === 'g:' + ch.group || t === 'door:' + G.door(ch)); },
  /** Does it touch any of these groups? (used for co-host screens) */
  touches(to, groups) { return !groups || STORY.characters.some(c => groups.includes(c.group) && G.hits(to, c)); },
  toLabel(to) {
    return [].concat(to || []).map(t => {
      if (t === 'all') return 'Everyone';
      if (t.startsWith('g:')) return STORY.groups[t.slice(2)] ? STORY.groups[t.slice(2)].name : t;
      if (t.startsWith('door:')) return STORY.worlds[t.slice(5)] ? Names.world(t.slice(5)) : t;
      const c = G.byId(t); return c ? c.name.split(' ')[0] : t;
    }).join(', ');
  },
  online(s, id, now = Date.now()) { const p = s.players && s.players[id]; return !!p && now - p.seen < 45000; },
  /** the player's record only if they have actually signed in on a phone (an invitation alone saves a profile, Nov 25) */
  signedIn(s, id) { const p = s.players && s.players[id]; return p && p.seen ? p : null; },
  noshow: (s, id) => !!(s.cast && s.cast[id] && s.cast[id].noshow)
};

/* ---------- who this tab is ----------
   A host code first, then a player code; a scan (a new tab) falls back to the phone's last code.
   { host: true, role } for a host, { id, group } for a player, null for nobody (the invitation). */
const Who = {
  code() {
    return sessionStorage.getItem('vh:host') || sessionStorage.getItem('vh:code') ||
      (() => { try { return localStorage.getItem('vh:lasthost') || localStorage.getItem('vh:last'); } catch (e) { return null; } })();
  },
  now() {
    if (typeof STORY === 'undefined') return null;
    const code = Who.code(), h = code && G.hostByCode(code), c = code && !h && G.byCode(code);
    return h ? { host: true, role: h.role } : c ? { id: c.id, group: c.group } : null;
  }
};

/* ---------- who may see what (Nov 23) ----------
   The night is stored in four places, so each phone only downloads what it's allowed to see:
     state/pub/...        everyone signed in (the clock, Bebbit, the evidence room, announcements)
     state/g/{group}/...  one group (the FBI's files, the crew's burner chat and sale)
     state/p/{id}/...     one person (their messages, their money, their ballot)
     state/h/...          the hosts (the log, the to-do list)
   The game itself still reads and writes ONE state object with the same paths as before:
   Route.split turns a write into the right places, Route.merge puts a phone's places back together.
   Hosts read everything. The database rules enforce the reading side. */
const Route = (() => {
  const uniq = a => [...new Set(a)];
  const NWC = () => (typeof STORY !== 'undefined' && STORY.nightwire) || {};
  /** where a NightBank account's money is kept: g/<group> for a shared group account, p/<id> for a person */
  function wallet(w) {
    const sw = (NWC().wallets || {})[w];
    if (sw) return [].concat(sw.members || []).map(m => m.startsWith('g:') ? 'g/' + m.slice(2) : 'p/' + m);
    return (typeof STORY !== 'undefined' && w && G.byId(w)) ? ['p/' + w] : [];
  }
  /** where a message addressed to `to` goes ('all', 'g:<group>', 'door:<world>', or a character id) */
  function to(t) {
    const out = [];
    [].concat(t || []).forEach(x => {
      if (x === 'all') out.push('pub');
      else if (x.startsWith('g:')) out.push('g/' + x.slice(2));
      else if (x.startsWith('door:')) Object.keys(STORY.groups).filter(g => STORY.groups[g].door === x.slice(5)).forEach(g => out.push('g/' + g));
      else out.push('p/' + x);
    });
    return out.includes('pub') ? ['pub'] : uniq(out);
  }
  const orHost = a => (a = uniq(a)).length ? a : ['h'];
  /* who can trace posts: the story's tracers, plus whoever won a trace on Cliff's Coat (they get the real poster of every post made after that) */
  const tracers = () => uniq(Object.entries(((typeof STORY !== 'undefined' && STORY.bebbit) || {}).powers || {}).filter(([, p]) => p.trace).map(([id]) => 'p/' + id)
    .concat(Object.entries((((typeof DB !== 'undefined' && DB.get && DB.get()) || {}).hunt || {}).prize || {}).filter(([, p]) => p && p.perk === 'trace').map(([id]) => 'p/' + id)));
  /* collections whose items go where their contents say (self = the path is the item itself) */
  const ITEMS = [
    { at: 'feed', fn: it => orHost(to(it.to)) },
    { at: 'nw/tx', fn: it => orHost(wallet(it.from).concat(wallet(it.to))) },
    { at: 'nw/loans', fn: it => orHost(wallet(it.lender).concat(wallet(it.to), it.borrower ? ['p/' + it.borrower] : [])) },
    { at: 'nw/bids', fn: it => uniq(['g/crew'].concat(wallet(it.from))) },
    { at: 'nw/sale', self: true, fn: it => uniq(['g/crew'].concat(...[].concat(it.pitched || []).map(wallet))) },
    { at: 'nw/freeup', fn: (it, key) => orHost(wallet(key)) },
    /* a loan request (Nov 25): only the person asking and the lender see it */
    { at: 'nw/loanreq', fn: it => orHost(uniq(['p/' + it.from].concat(wallet(((NWC().lending || {}).lender) || '')))) },
    { at: 'fbi/statements', fn: it => it.public && !it.withdrawn ? ['g/fbi', 'pub'] : ['g/fbi'] },
    { at: 'vote/ballots', fn: (it, key) => ['p/' + key] },
    /* a note to the host: only the player who wrote it (and the hosts) */
    { at: 'asks', fn: it => orHost(it.from ? ['p/' + it.from] : []) },
    /* what a guest wrote when asking for a different character: only that guest and the hosts (Nov 26) */
    { at: 'changereq', fn: (it, key) => ['p/' + key] },
    /* Cliff's Coat (NFC sidequest) and the oddities: each player's progress and finds are theirs alone; who finished is public (hunt/won) */
    { at: 'huntp', fn: (it, key) => ['p/' + key] },
    /* a Bebbit post is public, but who REALLY posted it is only for that person and anyone who can trace posts */
    { at: 'beb/posts', fn: () => ['pub'], fields: { real: it => it.real && G.byId(it.real) ? uniq(['p/' + it.real].concat(tracers())) : [] } }
  ];
  /* whole branches with one home (longest match wins); everything else is public */
  const STATIC = [['nw/chat', 'g/crew'], ['fbi/detained', 'pub'], ['fbi', 'g/fbi'], ['log', 'h'], ['todo', 'h'], ['cohosts', 'h'], ['sched', 'h'], ['clockLeader', 'h']];   /* sched: send-later messages and buzzes (Dec 19), hosts only */
  const under = (p, at) => p === at || p.startsWith(at + '/');
  function ruleFor(p) {
    const it = ITEMS.find(e => e.self ? under(p, e.at) : p.startsWith(e.at + '/'));
    if (it) return { item: it };
    const st = STATIC.filter(([at]) => under(p, at)).sort((a, b) => b[0].length - a[0].length)[0];
    return { bucket: st ? st[1] : 'pub' };
  }
  /* a write at or above a collection (e.g. 'nw/bids': null, or 'fbi': {...}) touches several places */
  const broad = p => ITEMS.some(e => (!e.self && e.at === p) || e.at.startsWith(p + '/')) || STATIC.some(([at]) => at.startsWith(p + '/'));

  /** the places in a stored tree: [['pub', obj], ['g/fbi', obj], ...] */
  function places(st) {
    if (!st) return [];
    const out = [];
    if (st.pub) out.push(['pub', st.pub]);
    Object.entries(st.g || {}).forEach(([k, v]) => out.push(['g/' + k, v]));
    Object.entries(st.p || {}).forEach(([k, v]) => out.push(['p/' + k, v]));
    if (st.h) out.push(['h', st.h]);
    return out;
  }
  const mine = who => !who ? ['pub'] : who.host ? null : ['pub', 'g/' + who.group, 'p/' + who.id];
  function deep(a, b) {
    for (const k in b) {
      const v = b[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) a[k] = deep(a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? a[k] : {}, v);
      else a[k] = v;
    }
    return a;
  }
  /** one phone's view: its places merged into the single state object the game reads (hosts get all of them) */
  function merge(st, who) {
    const can = mine(who), out = {};
    places(st).filter(([b]) => !can || can.includes(b)).forEach(([, v]) => deep(out, v));
    return out;
  }

  /** turn a game write { 'a/b': value } into writes to the right places (paths from the database root) */
  function split(u, view, st, who) {
    const out = {}, items = new Map(), host = !!(who && who.host);
    const put = (b, p, v) => { out['state/' + b + '/' + p] = v === undefined ? null : v; };
    const fieldsOf = e => e.fields || {};
    const holders = p => places(st).filter(([, v]) => getPath(v, p) !== undefined).map(([b]) => b);
    function wipe(p) {
      let bs = host ? places(st).map(([b]) => b) : (mine(who) || []).slice();
      ITEMS.filter(e => under(e.at, p)).forEach(e => {
        const coll = getPath(view, e.at); if (!coll || typeof coll !== 'object') return;
        const list = e.self ? [[e.at.split('/').pop(), coll]] : Object.entries(coll);
        list.forEach(([k, it]) => { if (it && typeof it === 'object') { bs = bs.concat(e.fn(it, k)); Object.values(fieldsOf(e)).forEach(f => { bs = bs.concat(f(it)); }); } });
      });
      STATIC.filter(([at]) => under(at, p)).forEach(([, b]) => bs.push(b));
      uniq(bs.concat(['pub'])).forEach(b => put(b, p, null));
    }
    function one(p, v) {
      if (p === 'rsvp' || p.startsWith('rsvp/') || p.startsWith('rsvpback/') || p === 'seats' || p.startsWith('seats/')) { out[p] = v === undefined ? null : v; return; }
      if (broad(p)) { wipe(p); if (v && typeof v === 'object') Object.keys(v).forEach(k => one(p + '/' + k, v[k])); return; }
      const r = ruleFor(p);
      if (r.bucket) { put(r.bucket, p, v); return; }
      const e = r.item, n = e.at.split('/').length;
      const ip = e.self ? e.at : p.split('/').slice(0, n + 1).join('/'), sub = p.slice(ip.length + 1);
      let rec = items.get(ip);
      if (!rec) { const old = clone(getPath(view, ip)); rec = { e, key: ip.split('/').pop(), old, now: clone(old), whole: false, patches: [] }; items.set(ip, rec); }
      if (!sub) { rec.now = clone(v); rec.whole = true; rec.patches = []; }
      else { if (rec.now == null || typeof rec.now !== 'object') rec.now = {}; setPath(rec.now, sub, v); rec.patches.push([sub, v]); }
    }
    Object.keys(u).sort((a, b) => a.split('/').length - b.split('/').length).forEach(k => one(k, u[k]));
    items.forEach((rec, ip) => {
      const { e, key, old, now } = rec, F = fieldsOf(e);
      const at = it => it && typeof it === 'object' ? e.fn(it, key) : [];
      const oldB = at(old), newB = at(now);
      if (now == null) {
        uniq(oldB.concat(host ? holders(ip) : [])).forEach(b => put(b, ip, null));
        Object.entries(F).forEach(([name, f]) => (old ? f(old) : []).forEach(b => put(b, ip + '/' + name, null)));
        return;
      }
      const strip = it => { const o = Object.assign({}, it); Object.keys(F).forEach(f => delete o[f]); return o; };
      newB.forEach(b => {
        if (rec.whole || !oldB.includes(b)) put(b, ip, strip(now));
        else rec.patches.filter(([s]) => !(s.split('/')[0] in F)).forEach(([s, v]) => put(b, ip + '/' + s, v));
      });
      oldB.filter(b => !newB.includes(b)).forEach(b => put(b, ip, null));
      Object.entries(F).forEach(([name, f]) => {
        const ob = old ? f(old) : [], nb = f(now);
        if (now[name] !== undefined) nb.forEach(b => put(b, ip + '/' + name, now[name]));
        ob.filter(b => !nb.includes(b)).forEach(b => put(b, ip + '/' + name, null));
      });
    });
    return out;
  }
  /** apply split writes to a stored tree (parents before children) */
  function apply(tree, out) { Object.keys(out).sort((a, b) => a.split('/').length - b.split('/').length).forEach(p => setPath(tree, p, out[p])); return tree; }
  return { split, merge, apply, places, wallet, to, mine };
})();

/* ---------- live sync ----------
   One shared "state" object. DB.update({'a/b': value}) changes it everywhere.
   Local mode keeps it in this browser and syncs every open tab, so several
   tabs can act as different phones. It stores the night in the same four places
   as the online database, so a test here shows exactly what each phone can see. */
const DB = (() => {
  if (CONFIG.BACKEND === 'firebase') return FireDB();
  const KEY = 'vh:' + CONFIG.GAME_ID + ':phys';
  let tree = {}, view = {}; const subs = [];
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel(KEY) : null;
  const who = () => Who.now();
  const load = () => {
    try { tree = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { tree = {}; }
    const w = who(); view = Route.merge(tree.state, w);
    if (w && w.host && tree.rsvp) view.rsvp = tree.rsvp;
    return view;
  };
  const emit = () => subs.forEach(f => { try { f(view); } catch (e) { console.error(e); } });
  load();
  if (bc) bc.onmessage = () => { load(); emit(); };
  window.addEventListener('storage', e => { if (e.key === KEY) { load(); emit(); } });
  function update(u) {
    load(); Route.apply(tree, Route.split(u, view, tree.state, who()));
    try { localStorage.setItem(KEY, JSON.stringify(tree)); }
    catch (e) { console.error(e); load(); emit(); return false; }   // storage full: undo and report
    load(); if (bc) bc.postMessage(1); emit(); return true;
  }
  return {
    get: () => view,
    peek: path => { load(); return Promise.resolve(getPath(tree, path) ?? null); },
    fresh: load,
    on(f) { subs.push(f); f(view); },
    update,
    /** run fn(state) while holding a lock on `key`; fn returns the writes, or null to cancel. Resolves true if saved. */
    guard(key, fn) { const u = fn(load()); return Promise.resolve(u ? update(u) : false); },
    /** clears the night; the replies (rsvp) are never touched */
    /* a night reset keeps what players set up before the night: accepted, pronouns, change requests (players/{id}/profile) */
    reset() { load(); const keep = keepProfiles(((tree.state || {}).pub || {}).players); delete tree.state; if (keep) tree.state = { pub: { players: keep } }; try { localStorage.setItem(KEY, JSON.stringify(tree)); } catch (e) { } load(); if (bc) bc.postMessage(1); emit(); },
    reclaim() { load(); emit(); return Promise.resolve(); },
    who,
    net: () => ({ online: true, drops: 0, since: 0 }),
    loaded: () => Promise.resolve(),
    ready: Promise.resolve(), backend: 'local'
  };
})();

/* ---------- the online database (CONFIG.BACKEND = 'firebase') ----------
   Same calls as local mode, so no page has to change. Layout in Firebase:
     /state/pub|g|p|h/... the night, split by who may see it (see Route above)
     /rsvp/{id}       invitation replies: anyone can send one, only hosts can read them, none can be deleted
     /sessions/{uid}  which character (or host) this phone signed in as, proved with a hashed code word
     /codes/{hash}    the hashed code words (imported once in the Firebase console; nobody can read them)
     /locks/{key}     short locks so two phones can't spend the same money at once
   Every tab signs in anonymously (each tab its own sign-in, so one computer can test several phones).
   Writes wait until the sign-in is done, then go out as one multi-path update. */
function FireDB() {
  const subs = [];
  let tree = { state: {} }, rsvp = null, uidNow = null, me = null, listening = [], skew = 0;
  const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(CONFIG.FIREBASE);
  const auth = firebase.auth(app), db = firebase.database(app);
  let cache = {};
  const emit = () => { cache = Route.merge(tree.state, me); if (rsvp && me && me.host) cache.rsvp = rsvp; subs.forEach(f => { try { f(cache); } catch (e) { console.error(e); } }); };
  const status = (on, msg) => { document.documentElement.classList.toggle('db-offline', !on); if (msg) console.warn('[db]', msg); };
  db.ref('.info/serverTimeOffset').on('value', s => { skew = s.val() || 0; });
  const now = () => Date.now() + skew;

  /* sign in (anonymous, one per tab) */
  const user = auth.setPersistence(firebase.auth.Auth.Persistence.SESSION).catch(() => {}).then(() => new Promise(res => {
    const off = auth.onAuthStateChanged(u => { if (u) { off(); uidNow = u.uid; res(u); } });
    if (!auth.currentUser) auth.signInAnonymously().catch(e => { status(false, 'sign-in failed: ' + e.code); });
  }));
  const hash = async code => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('vanishing-hour:' + normCode(code)));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  };
  function stopListening() { listening.forEach(r => r.off()); listening = []; }
  /* a host downloads the whole night; a phone only its places (everyone's, its group's, its own) */
  /* "loaded": resolves once this tab has its first copy of everything it watches (or has nothing to watch) */
  let gotIt, loaded = new Promise(r => { gotIt = r; });
  function listen() {
    stopListening(); tree = { state: {} }; rsvp = null;
    let waiting = 0;
    const watch = (path, set) => { const r = db.ref(path); listening.push(r); waiting++; let first = true; const done = () => { if (first) { first = false; if (--waiting === 0) gotIt(); } }; r.on('value', snap => { set(snap.val()); emit(); done(); }, e => { status(false, path + ': ' + e.code); done(); }); };
    if (me.host) {
      watch('state', v => { tree.state = v || {}; });
      watch('rsvp', v => { rsvp = v || {}; });
    } else {
      watch('state/pub', v => { tree.state.pub = v || undefined; });
      watch('state/g/' + me.group, v => { tree.state.g = { [me.group]: v || {} }; });
      watch('state/p/' + me.id, v => { tree.state.p = { [me.id]: v || {} }; });
    }
  }
  /* prove the code word: write /sessions/{uid}; the rules check the hash against /codes */
  async function claim() {
    await user;
    if (typeof STORY === 'undefined') return null;   /* the invitation page: anonymous is enough to send an RSVP */
    const code = Who.code(), h = code && G.hostByCode(code), c = code && !h && G.byCode(code);
    if (!h && !c) { me = null; stopListening(); tree = { state: {} }; rsvp = null; emit(); return null; }
    const rec = h ? { h: await hash(code), role: 'host', host: h.role, at: Date.now() } : { h: await hash(code), role: 'player', id: c.id, group: c.group, at: Date.now() };
    try { await db.ref('sessions/' + uidNow).set(rec); } catch (e) { status(false, 'that code word was refused by the database (' + e.code + ')'); return null; }
    me = h ? { host: true, role: h.role } : { id: c.id, group: c.group };
    listen(); status(true); return rec;
  }
  const safe = () => claim().then(rec => { if (!rec) gotIt(); return rec; }, e => { console.warn('[db] sign-in problem', e); gotIt(); return null; });
  let ready = safe();

  /* Firebase can't take two paths where one contains the other in one update: fold children into parents */
  function fold(u) {
    const keys = Object.keys(u).sort((a, b) => a.split('/').length - b.split('/').length || (a < b ? -1 : 1)), out = {};
    keys.forEach(k => {
      const parent = Object.keys(out).find(p => k.startsWith(p + '/'));
      const v = u[k] == null ? null : clone(u[k]);
      if (parent) { if (out[parent] === null || typeof out[parent] !== 'object') out[parent] = {}; setPath(out[parent], k.slice(parent.length + 1), v); }
      else out[k] = v;
    });
    return out;
  }
  /* connection health: how many times this tab has dropped off (shown on the host's Health tab) */
  const net = { online: false, drops: 0, since: Date.now() }; let wasOn = false;
  db.ref('.info/connected').on('value', s => {
    const on = !!s.val(); status(on);
    if (wasOn && !on) net.drops++;
    if (on !== net.online) net.since = Date.now();
    net.online = on; if (on) wasOn = true;
  });
  const send = u => db.ref().update(fold(Route.split(u, cache, tree.state, me)));

  return {
    get: () => cache,
    /** read one value straight from the database (for pages without a sign-in, e.g. the reply card reading its own casting) */
    peek: path => user.then(() => db.ref(path).once("value")).then(s => s.val(), () => null),
    fresh: () => cache,
    on(f) { subs.push(f); f(cache); },
    /** returns a promise of true (saved) or false (refused); callers that don't care can ignore it */
    update(u) {
      return ready.then(() => send(u)).then(() => true, e => {
        console.warn('[db] write refused', e && e.code, Object.keys(u));
        if (typeof Report !== 'undefined' && !Object.keys(u).every(k => k.startsWith('log/'))) Report.err('a save was refused (' + Object.keys(u).slice(0, 3).join(', ') + ')');
        return false;
      });
    },
    /** Spend safely: take a short lock on `key` (a NightBank account), then run fn(state) on the newest
        state and save what it returns (null = cancel). Two phones can't both pass the check at once. */
    guard(key, fn) {
      return ready.then(async () => {
        const ref = db.ref('locks/' + String(key).replace(/[.#$\[\]\/]/g, '_'));
        let got = false;
        for (let i = 0; i < 25 && !got; i++) {
          const r = await ref.transaction(cur => (cur && cur.by !== uidNow && now() - cur.at < 8000) ? undefined : { by: uidNow, at: now() }, null, false).catch(() => null);
          got = !!(r && r.committed);
          if (!got) await new Promise(res => setTimeout(res, 120 + Math.random() * 200));
        }
        if (!got) { console.warn('[db] busy:', key); if (typeof Report !== 'undefined') Report.err('an account stayed locked too long (' + key + ')'); return false; }
        try {
          await new Promise(res => setTimeout(res, 60));   /* let the last holder's writes arrive */
          const u = fn(cache); if (!u) return false;
          await send(u); return true;
        } catch (e) { console.warn('[db] guarded write refused', e && e.code); return false; }
        finally { ref.remove().catch(() => {}); }
      });
    },
    reset() {
      return ready.then(async () => {
        const keep = keepProfiles((await db.ref('state/pub/players').once('value')).val());
        await db.ref('state').remove();
        if (keep) await db.ref('state/pub/players').update(keep);
      }).catch(e => console.warn('[db] reset refused', e.code));
    },
    /** call after signing in or out, so the database knows who this tab is now */
    reclaim() { ready = safe(); return ready; },
    who: () => me,
    net: () => net,
    /** resolves when the first data has arrived (use before reading DB.get() on page load) */
    loaded: () => ready.then(() => Promise.race([loaded, new Promise(r => setTimeout(r, 6000))])),
    get ready() { return ready; },
    backend: 'firebase'
  };
}

/* ---------- who is using this tab ----------
   Kept per tab (sessionStorage), so two tabs can be two different players. */
const Session = {
  player() { const c = sessionStorage.getItem('vh:code'); return c ? G.byCode(c) : null; },
  host() { const c = sessionStorage.getItem('vh:host'); return c ? G.hostByCode(c) : null; },
  /** Try a code word. Returns 'host', 'player' or null. */
  signIn(code) {
    /* the phone also remembers the last code word, so a scanned QR (which opens a new tab) knows who's scanning */
    const keep = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } };
    if (G.hostByCode(code)) { sessionStorage.setItem('vh:host', normCode(code)); keep('vh:lasthost', normCode(code)); if (DB.reclaim) DB.reclaim(); return 'host'; }
    if (G.byCode(code)) { sessionStorage.setItem('vh:code', normCode(code)); keep('vh:last', normCode(code)); if (DB.reclaim) DB.reclaim(); return 'player'; }
    return null;
  },
  /** Who scanned this (a new tab): this tab's sign-in, or the last one on this phone. */
  lastPlayer() { let c = sessionStorage.getItem('vh:code'); if (!c) try { c = localStorage.getItem('vh:last'); } catch (e) { } return c ? G.byCode(c) : null; },
  /** has a host signed in on this device? (works even where the host list isn't loaded, e.g. a player's view) */
  hostDevice() { try { return !!(sessionStorage.getItem('vh:host') || localStorage.getItem('vh:lasthost')); } catch (e) { return false; } },
  lastHost() { let c = sessionStorage.getItem('vh:host'); if (!c) try { c = localStorage.getItem('vh:lasthost'); } catch (e) { } return c ? G.hostByCode(c) : null; },
  signOut() { sessionStorage.removeItem('vh:code'); sessionStorage.removeItem('vh:host'); try { localStorage.removeItem('vh:last'); localStorage.removeItem('vh:lasthost'); } catch (e) { } if (DB.reclaim) DB.reclaim(); }
};

/* ---------- the game clock ----------
   state.clock = { i, startedAt, len, paused, pausedAt }
   i = phase number (-1 before the night starts, phases.length when it's over).
   Real milliseconds are stored; "speed" (Setup, for testing) makes game time run faster. */
/* ---------- seats and the waitlist (Dec 23) ----------
   The first CONFIG.CAP seats go to whoever said they're coming first (a plus-one is a seat of its own, timed from when
   it was added). Everyone after waits in order and moves up by themselves when someone drops out or is archived.
   seatAt = when this person last started taking a seat (switching from "no" back to "yes" goes to the back). */
const Seats = {
  cap: () => CONFIG.CAP || 40,
  plan(rsvp) {
    const items = [];
    Object.entries(rsvp || {}).forEach(([id, r]) => {
      if (!r || r.archived || r.reply === 'no') return;
      items.push({ key: id, at: r.seatAt || r.at || 0 });
      if (r.plus) items.push({ key: id + ':plus', at: r.plus.at || r.seatAt || r.at || 0 });
    });
    items.sort((a, b) => a.at - b.at || (a.key < b.key ? -1 : 1));
    const of = {}; let wait = 0;
    items.forEach((x, i) => { of[x.key] = i < Seats.cap() ? 'in' : 'w' + (++wait); });
    return { of, taken: Math.min(items.length, Seats.cap()), waiting: wait, full: items.length >= Seats.cap() };
  }
};

const Clock = {
  speed: s => (s.setup && s.setup.speed) || 1,
  auto: s => !(s.setup && s.setup.auto === false),
  /** Length of phase i in game minutes (Setup can override the story's default). */
  mins(s, i) { const p = STORY.phases[i]; const o = s.setup && s.setup.len && s.setup.len[p.id]; return o || p.min; },
  /** Game minutes from the start of the night to the start of phase i. */
  startOf(s, i) { let t = 0; for (let k = 0; k < i && k < STORY.phases.length; k++) t += Clock.mins(s, k); return t; },
  read(s, now = Date.now()) {
    const c = s.clock, n = STORY.phases.length;
    if (!c || typeof c.i !== 'number' || c.i < 0) return { state: 'before', i: -1 };
    if (c.i >= n) return { state: 'over', i: n };
    const sp = Clock.speed(s), t = c.paused ? c.pausedAt : now, el = Math.max(0, t - c.startedAt);
    return {
      state: c.paused ? 'paused' : 'live', i: c.i, phase: STORY.phases[c.i],
      elapsedMin: el * sp / 60000, lenMin: c.len * sp / 60000,
      remainGameMs: (c.len - el) * sp, frac: Math.min(1, el / c.len),
      nightMin: Clock.startOf(s, c.i) + el * sp / 60000
    };
  },
  /** Start (or restart) phase i. Cues from that phase onward are cleared so they can fire again. */
  start(i) {
    const s = DB.fresh(), n = STORY.phases.length, u = {};
    if (i >= n) { u.clock = { i: n }; Clock.log(u, 'clock', 'The night is over.'); return DB.update(u); }
    for (let k = i; k < n; k++) STORY.phases[k].cues.forEach((c, j) => { u['feed/' + STORY.phases[k].id + '_' + j] = null; });
    const from = Clock.startOf(s, i); ((STORY.bebbit && STORY.bebbit.chatter) || []).forEach((c, j) => { if (c.at >= from) u['chatter/' + j] = null; });
    u.clock = { i, startedAt: Date.now(), len: Clock.mins(s, i) * 60000 / Clock.speed(s), paused: false, pausedAt: 0 };
    /* a big beat: every phone in the room flashes and buzzes at once (Pulse, below) */
    if (STORY.phases[i].pulse) u.pulse = Object.assign({ at: Date.now(), phase: STORY.phases[i].id }, STORY.phases[i].pulse);
    Clock.log(u, 'clock', 'Phase started: ' + STORY.phases[i].name);
    DB.update(u);
  },
  pause() { const c = DB.fresh().clock; if (!c || c.paused || c.i < 0) return; const u = { 'clock/paused': true, 'clock/pausedAt': Date.now() }; Clock.log(u, 'clock', 'Clock paused.'); DB.update(u); },
  resume() { const c = DB.fresh().clock; if (!c || !c.paused) return; const u = { 'clock/paused': false, 'clock/startedAt': c.startedAt + (Date.now() - c.pausedAt), 'clock/pausedAt': 0 }; Clock.log(u, 'clock', 'Clock resumed.'); DB.update(u); },
  add(min) { const s = DB.fresh(), c = s.clock; if (!c || c.i < 0 || c.i >= STORY.phases.length) return; const u = { 'clock/len': Math.max(1000, c.len + min * 60000 / Clock.speed(s)) }; Clock.log(u, 'clock', (min > 0 ? 'Added ' : 'Removed ') + Math.abs(min) + ' minutes.'); DB.update(u); },
  /** a line in the host log; `by` says who did it ('host:main', 'host:fbi', 'host:crew' or a character id) */
  log(u, tag, text) { const w = DB.who ? DB.who() : null; u['log/' + uid('l')] = { at: Date.now(), tag, text, by: w ? (w.host ? 'host:' + w.role : w.id) : null }; },
  /** Run by host pages a few times a second: sends due cues and moves to the next phase when time is up. */
  tick() {
    const s = DB.get(), r = Clock.read(s);
    if (r.state !== 'live') return;
    const u = {};
    r.phase.cues.forEach((c, j) => {
      const id = r.phase.id + '_' + j;
      if (c.at <= r.elapsedMin && !(s.feed && s.feed[id])) Clock.cue(u, r.phase, j);
    });
    /* background chatter on Bebbit (non-characters), so the real posts are harder to spot */
    const ch = (STORY.bebbit && STORY.bebbit.chatter) || [];
    if (typeof Bebbit !== 'undefined') ch.forEach((c, j) => { if (c.at <= r.nightMin && !(s.chatter && s.chatter[j])) { u['chatter/' + j] = Date.now(); Bebbit.post(u, { by: c.by, text: c.text, plant: true, id: 'chat_' + j }); } });
    /* NightBank: freed-up money arriving, loans going overdue */
    if (typeof NW !== 'undefined' && NW.tick) NW.tick(s, u);
    if (Object.keys(u).length) DB.update(u);
    if (r.remainGameMs <= 0 && Clock.auto(s)) { const f = DB.fresh().clock; if (f && f.i === r.i && !f.paused) Clock.start(r.i + 1); }
  },
  /** Send one cue to its players' phones. */
  cue(u, phase, j) {
    const c = phase.cues[j], id = phase.id + '_' + j;
    /* the feed entry doubles as the "already sent" marker; a cue with no "to" reaches no phone */
    u['feed/' + id] = { to: c.to || [], title: c.title || 'Planted post', text: c.text || (c.post ? c.post.text : ''), at: Date.now(), kind: c.to ? 'cue' : 'plant' };
    if (c.to) Clock.log(u, 'cue', 'Cue sent to ' + G.toLabel(c.to) + ': ' + (c.title || c.text));
    if (c.post && typeof Bebbit !== 'undefined') Bebbit.post(u, Object.assign({ plant: true, id: 'cue_' + id }, c.post));
  }
};

/* ---------- error reports (Nov 23) ----------
   When something goes wrong on a phone (a script error, a refused save, a stuck money lock),
   it writes one line to the host log (tag 'error'), shown on the host's Health tab.
   At most 8 different errors per page load, each only once; nothing is sent before sign-in. */
const Report = (() => {
  let n = 0; const seen = new Set();
  function err(msg) {
    try {
      const w = DB.who ? DB.who() : null; if (!w || n >= 8) return;
      const key = String(msg || 'unknown error').slice(0, 160); if (seen.has(key)) return;
      seen.add(key); n++;
      const page = location.pathname.split('/').filter(Boolean).pop() || 'index.html';
      const u = {}; Clock.log(u, 'error', page + ': ' + key); DB.update(u);
    } catch (e) { }
  }
  window.addEventListener('error', e => err(e.message || 'script error'));
  window.addEventListener('unhandledrejection', e => err('unhandled: ' + ((e.reason && e.reason.message) || e.reason)));
  return { err };
})();

/* ---------- the names players see (Nov 24) ----------
   The bank goes by a different name in each world: Bebbit Banking (guests and staff), the Federal
   Credit Union (FBI) and Omnizon Wallet (NIGHTWIRE). They all work the same; it's one system.
   NIGHTWIRE itself goes by Omnizon. The story files still say "NightBank" and "NIGHTWIRE";
   Names.say(text, reader) swaps them for whoever is reading, as the text is shown.
   The host terminal keeps the real names. */
const Names = {
  world: d => d === 'nightwire' ? 'Omnizon' : ((typeof STORY !== 'undefined' && STORY.worlds && STORY.worlds[d]) || {}).name || d,
  bank(ch) {
    let d = null; try { d = ch && !ch.host && ch.group ? G.door(ch) : null; } catch (e) { }
    return d === 'bebbit' ? 'Bebbit Banking' : d === 'fbi' ? 'Federal Credit Union' : d === 'nightwire' ? 'Omnizon Wallet' : 'NightBank';
  },
  say(text, ch) {
    if (text == null) return text;
    const t = String(text).replace(/NIGHTWIRE/g, 'Omnizon'), b = Names.bank(ch);
    if (b === 'NightBank') return t;
    return t.replace(/NightBank receipt/g, 'bank receipt')
      .replace(/\b(person's|their|someone's|a|any) NightBank account/g, '$1 bank account')
      .replace(/NightBank (?:wallet|account)/g, b === 'Omnizon Wallet' ? b : b + ' account')
      .replace(/NightBank/g, b);
  }
};

/* ---------- the character invite (Nov 25) ----------
   What a player sets up before the night lives at players/{id}/profile = { opened, accepted, pronouns,
   change: { note, at }, dossier } (see you.html). A night reset keeps it. */
function keepProfiles(players) {
  if (!players) return null; const out = {};
  Object.entries(players).forEach(([id, p]) => { if (p && p.profile) out[id] = { profile: p.profile }; });
  return Object.keys(out).length ? out : null;
}
/** pronouns for a character: fixed by the story (Rowan, Victor), or chosen by the player when they accepted */
const Pron = {
  fixed: id => ((typeof STORY !== 'undefined' && STORY.pronouns) || {})[id] || null,
  profile: (id, s) => ((((s || (typeof DB !== 'undefined' ? DB.get() : {})) || {}).players || {})[id] || {}).profile || null,
  of(id, s) { return Pron.fixed(id) || (Pron.profile(id, s) || {}).pronouns || ''; },
  /** a small tag to put after a name: " (she/her)" as HTML, or '' */
  tag(id, s) { const p = Pron.of(id, s); return p ? ` <span class="pron">${esc(p)}</span>` : ''; },
  /* Story text names a character's pronouns with tags, so it reads right for whatever the player chose
     (Nov 26). A tag is {id:word}, the word written as if the character were "he":
       {charlie:he} {charlie:him} {charlie:his} {charlie:hers} (= his/hers/theirs) {charlie:himself}
     and the verb that follows: {charlie:is} {charlie:was} {charlie:has} {charlie:does} {charlie:s} (says / say).
     A capital letter ({charlie:He}) capitalises the result. Before the player picks, the story's
     own default is used (STORY.pronounDefaults), then they/them. */
  SETS: {
    he: { he: 'he', him: 'him', his: 'his', hers: 'his', himself: 'himself', is: 'is', was: 'was', has: 'has', does: 'does', s: 's', es: 'es', ies: 'ies' },
    she: { he: 'she', him: 'her', his: 'her', hers: 'hers', himself: 'herself', is: 'is', was: 'was', has: 'has', does: 'does', s: 's', es: 'es', ies: 'ies' },
    they: { he: 'they', him: 'them', his: 'their', hers: 'theirs', himself: 'themself', is: 'are', was: 'were', has: 'have', does: 'do', s: '', es: '', ies: 'y' }
  },
  setFor(id, s) {
    const p = String(Pron.of(id, s) || ((typeof STORY !== 'undefined' && STORY.pronounDefaults) || {})[id] || 'they/them').toLowerCase().trim();
    const k = p.split('/')[0].trim();
    if (Pron.SETS[k]) return Pron.SETS[k];
    /* their own pronouns (e.g. xe/xem): subject and object as given, the rest kept simple and singular */
    const [a, b] = p.split('/').map(x => x.trim()), c = G.byId(id), nm = c ? c.name.split(' ')[0] + "'s" : 'their';
    return { he: a, him: b || a, his: nm, hers: nm, himself: (b || a) + 'self', is: 'is', was: 'was', has: 'has', does: 'does', s: 's', es: 'es', ies: 'ies' };
  },
  fill(text, s) {
    return String(text).replace(/\{([a-z]+):([A-Za-z]+)\}/g, (m, id, w) => {
      try { if (typeof G === 'undefined' || !G.byId(id)) return m; } catch (e) { return m; }
      const set = Pron.setFor(id, s), v = set[w.toLowerCase()]; if (v == null) return m;
      return w[0] === w[0].toUpperCase() ? v.charAt(0).toUpperCase() + v.slice(1) : v;
    });
  }
};
PRON_FILL = t => Pron.fill(t);



/* ---------- the two co-host handlers, and merging them (Nov 26, Jacob) ----------
   Co-hosts are cast from the RSVP list like players (rsvp/{id}/cohost = 'fbi' | 'crew').
   If one can't make it, the main host flips Setup > Co-hosts > "Merge the handlers"
   (setup/merge = true): both handler codes then see and run every handler group, and their host
   book covers both jobs. Flip it back and each goes back to their own groups. */
const Handlers = {
  ROLES: ['fbi', 'crew'],
  merged: s => !!((((s || (typeof DB !== 'undefined' ? DB.get() : {})) || {}).setup) || {}).merge,
  /** bring STORY.hosts in line with the merge switch (call before drawing) */
  apply(s) {
    if (typeof STORY === 'undefined' || !STORY.hosts) return;
    const on = Handlers.merged(s), hs = STORY.hosts.filter(h => Handlers.ROLES.includes(h.role));
    hs.forEach(h => { if (!h._g) { h._g = (h.groups || []).slice(); h._l = h.label; } });
    const both = [...new Set([].concat(...hs.map(h => h._g)))];
    hs.forEach(h => { h.groups = on ? both.slice() : h._g.slice(); h.label = on ? 'Both handlers (merged)' : h._l; });
  },
  /** who is cast as each co-host, from the RSVP list: { fbi: {first,last,...}, crew: ... } */
  cast(s) { const out = {}; Object.values(((s || DB.get()) || {}).rsvp || {}).forEach(r => { if (r && !r.archived && r.cohost) out[r.cohost] = r; if (r && !r.archived && r.plus && r.plus.cohost) out[r.plus.cohost] = r.plus; }); return out; }
};
/* ---------- a note to the host (Nov 25, Jacob) ----------
   Any player can write to the hosts at any time: from their invitation, and all night from the app.
   Saved at asks/{key} = { from, text, at, where }, which lives only in that player's private branch
   (and the hosts see everything). The host terminal lists them under Messages. */
const HostNote = {
  send(from, text, where) {
    text = String(text || '').trim().slice(0, 500); if (!from || !text) return false;
    DB.update({ ['asks/' + uid('n')]: { from, text, at: Date.now(), where: where || 'app' } }); return true;
  },
  mine: (id, s) => Object.entries(((s || DB.get()) || {}).asks || {}).filter(([, n]) => n && n.from === id).map(([k, n]) => Object.assign({ key: k }, n)).sort((a, b) => b.at - a.at),
  /** a small dialog with a text box; resolves true once sent */
  open(from, where) {
    return new Promise(done => {
      const el = document.createElement('div'); el.className = 'ask hn'; el.setAttribute('role', 'presentation');
      el.innerHTML = `<div class="ask-card" role="dialog" aria-modal="true" aria-labelledby="hnT">
        <small class="ask-title" id="hnT">A note to the host</small>
        <p class="ask-text">Questions, a change you need, something that isn't working, or a secret only the host should know. Only the hosts will read it.</p>
        <textarea class="field hn-in" maxlength="500" rows="4" placeholder="Write your note"></textarea>
        <div class="ask-btns"><button type="button" class="btn ghost hn-no">Cancel</button><button type="button" class="btn primary hn-yes">Send</button></div></div>`;
      document.body.appendChild(el);
      const inp = el.querySelector('.hn-in'), prev = document.activeElement;
      const close = ok => { el.classList.add('out'); setTimeout(() => el.remove(), 180); try { prev && prev.focus && prev.focus({ preventScroll: true }); } catch (e) { } done(ok); };
      el.addEventListener('click', e => {
        if (e.target === el || e.target.closest('.hn-no')) close(false);
        else if (e.target.closest('.hn-yes')) { if (HostNote.send(from, inp.value, where)) close(true); else inp.focus(); }
      });
      el.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(false); } e.stopPropagation(); });
      setTimeout(() => inp.focus(), 30);
    });
  }
};
/* ---------- the print lock (Nov 25, Jacob; reworked the same day) ----------
   Printing or saving as PDF from print.html, posters.html, badges.html and books.html needs the main
   host AND the print password, every time. Until it's typed, anything printed (the Print button,
   Ctrl/Cmd+P, the browser's own Print menu) comes out as one "protected document" page, never the
   real content. After each print the page locks again. Co-hosts can still read on screen.
   Only a hash of the password is stored here. */
const PrintLock = (() => {
  const HASH = 'ebb93aa9c0603b6608b7bc87dda0c8746527d4ceab4e4a226073f3c879e6cfbd';
  let open = false;
  const isMain = () => { const h = typeof Session !== 'undefined' && Session.lastHost ? Session.lastHost() : null; return !!(h && h.role === 'main'); };
  const lock = () => document.body.classList.add('print-locked');
  const unlock = () => document.body.classList.remove('print-locked');
  async function hash(v) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('vanishing-hour-print:' + normCode(v))); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  function close(el) { open = false; el.classList.add('out'); setTimeout(() => el.remove(), 200); }
  /** ask for the password, then run go() (window.print) with the page unlocked */
  function ask(go) {
    if (open) return; open = true;
    const main = isMain(), el = document.createElement('div');
    el.className = 'pwl'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'pl-t');
    el.innerHTML = `<form class="pl-card" autocomplete="off">
        <span class="pl-ic">${ICON}</span>
        <h2 id="pl-t">${main ? 'Print password' : 'Printing is locked'}</h2>
        <p>${main ? 'The printouts give away the whole game, so they need the print password each time.' : 'Only the main host can print or save these pages. You can still read everything here on screen.'}</p>
        ${main ? `<label class="pl-f"><span>Password</span><span class="pl-in"><input type="password" id="pl-pw" autocapitalize="characters" spellcheck="false" aria-label="Print password"><button type="button" class="pl-eye" data-pl="eye" aria-label="Show the password">Show</button></span></label><div class="pl-err" role="alert"></div>` : ''}
        <div class="pl-btns"><button type="button" class="pl-no" data-pl="cancel">${main ? 'Cancel' : 'OK'}</button>${main ? '<button type="submit" class="pl-yes">Unlock and print</button>' : ''}</div>
        <small class="pl-c">${esc(typeof COPYRIGHT !== 'undefined' ? COPYRIGHT : '')}</small></form>`;
    document.body.appendChild(el);
    const pw = el.querySelector('#pl-pw'), card = el.querySelector('.pl-card');
    setTimeout(() => (pw || el.querySelector('.pl-no')).focus(), 30);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-pl]'); if (e.target === el) return close(el); if (!b) return;
      if (b.dataset.pl === 'cancel') return close(el);
      if (b.dataset.pl === 'eye') { const show = pw.type === 'password'; pw.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-label', show ? 'Hide the password' : 'Show the password'); pw.focus(); }
    });
    el.addEventListener('keydown', e => { if (e.key === 'Escape') close(el); e.stopPropagation(); });
    card.addEventListener('submit', async e => {
      e.preventDefault(); if (!main) return close(el);
      if (await hash(pw.value) !== HASH) { el.querySelector('.pl-err').textContent = "That isn't the print password."; card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); pw.select(); return; }
      close(el); unlock();
      setTimeout(() => { try { go(); } finally { setTimeout(lock, 500); } }, 260);
    });
  }
  function install() {
    if (!document.getElementById('print-lock-css')) {
      const st = document.createElement('style'); st.id = 'print-lock-css';
      st.textContent = `
        @media print {
          body.print-locked > * { display: none !important; }
          body.print-locked { background: #fff !important; }
          body.print-locked::before { content: "Protected document"; display: block; margin: 3in auto 0; text-align: center; font: 600 22pt Georgia, serif; color: #222; }
          body.print-locked::after { content: "The Vanishing Hour. Printing needs the main host's print password.\\A ${(typeof COPYRIGHT !== 'undefined' ? COPYRIGHT : '').replace(/"/g, '')}"; white-space: pre-line; display: block; margin: 14pt auto 0; max-width: 5in; text-align: center; font: 11pt/1.6 Georgia, serif; color: #555; }
        }
        .pwl { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 16px; background: rgba(10,12,18,.62); backdrop-filter: blur(6px); animation: plIn .2s both; }
        .pwl.out { animation: plOut .2s both; }
        @keyframes plIn { from { opacity: 0; } } @keyframes plOut { to { opacity: 0; } }
        .pl-card { width: min(100%, 380px); padding: 24px 22px 18px; border-radius: 18px; background: #fff; color: #15171d; text-align: center; box-shadow: 0 30px 80px -20px rgba(0,0,0,.6); font: 15px/1.5 Inter, system-ui, sans-serif; animation: plPop .35s cubic-bezier(.2,.9,.3,1.2) both; }
        @keyframes plPop { from { transform: translateY(12px) scale(.96); opacity: 0; } }
        .pl-card.shake { animation: shake .45s; }
        .pl-ic { display: inline-grid; place-items: center; width: 52px; height: 52px; border-radius: 50%; background: #15171d; margin-bottom: 10px; }
        .pl-ic svg { width: 24px; height: 24px; fill: none; stroke: #e8c877; stroke-width: 2; }
        .pl-card h2 { margin: 0 0 6px; font: 700 20px Inter, sans-serif; }
        .pl-card p { margin: 0 0 14px; color: #555b68; font-size: 14px; }
        .pl-f { display: block; text-align: left; } .pl-f > span:first-child { display: block; font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #6b7080; margin-bottom: 6px; }
        .pl-in { display: flex; border: 1.5px solid #d6d9e0; border-radius: 12px; overflow: hidden; }
        .pl-in:focus-within { border-color: #15171d; }
        .pl-in input { flex: 1; min-width: 0; border: 0; outline: 0; padding: 12px 14px; font: 600 17px 'IBM Plex Mono', ui-monospace, monospace; letter-spacing: .08em; background: #fff; color: #15171d; }
        .pl-eye { border: 0; background: #f2f3f6; padding: 0 14px; font: 600 13px Inter, sans-serif; color: #15171d; cursor: pointer; }
        .pl-err { min-height: 20px; margin-top: 6px; font-size: 13px; color: #b4232a; text-align: left; }
        .pl-btns { display: flex; gap: 8px; margin-top: 8px; }
        .pl-btns button { flex: 1; min-height: 46px; border-radius: 999px; font: 700 15px Inter, sans-serif; cursor: pointer; }
        .pl-no { border: 1.5px solid #d6d9e0; background: #fff; color: #15171d; }
        .pl-yes { border: 0; background: #15171d; color: #fff; }
        .pl-c { display: block; margin-top: 14px; font-size: 11px; color: #9aa0ad; }
        @media print { .pwl { display: none !important; } }`;
      document.head.appendChild(st);
    }
    lock();
    /* Ctrl/Cmd+P asks for the password instead of printing */
    document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) { e.preventDefault(); ask(() => window.print()); } });
    /* whatever happens, the page is locked again after printing */
    addEventListener('afterprint', () => setTimeout(lock, 100));
  }
  return { ask, install, sync: lock };
})();

/* ---------- in-page confirmations (instead of the browser's "Are you sure?" popups) ----------
   Ask.sure(text, again, opts) is used inside ordinary click/submit handlers:
     if (!Ask.sure('Send $500?', () => onClick(e, ctx))) return true;
   The first time it opens the site's own dialog and returns false. If the person says yes, it
   runs `again` (the same handler once more), and this time Ask.sure returns true, so the action
   goes ahead exactly as before. Works the same with a mouse, a finger or the keyboard.
   opts: { ok: 'Send', cancel: 'Cancel', danger: true, title: 'NightBank' }
   Ask.input(text, value, cb, opts) asks for a value (the host's "± money"). */
const Ask = (() => {
  let pass = null, open = null;
  function close(v) {
    if (!open) return; const o = open; open = null;
    o.el.classList.add('out'); setTimeout(() => o.el.remove(), 180);
    if (o.prev && o.prev.focus) try { o.prev.focus({ preventScroll: true }); } catch (e) { }
    o.done(v);
  }
  function show(text, opts, field, done) {
    if (open) close(null);
    const el = document.createElement('div'); el.className = 'ask'; el.setAttribute('role', 'presentation');
    const id = uid('ask');
    el.innerHTML = `<div class="ask-card${opts.danger ? ' danger' : ''}" role="alertdialog" aria-modal="true" aria-labelledby="${id}">
      ${opts.title ? `<small class="ask-title">${esc(opts.title)}</small>` : ''}
      <p class="ask-text" id="${id}">${esc(text)}</p>
      ${field ? `<input class="field ask-in" type="${field.mode === 'password' ? 'password' : 'text'}" value="${esc(field.value || '')}" inputmode="${field.mode === 'password' ? 'text' : (field.mode || 'text')}" aria-label="${esc(text)}" autocomplete="off">` : ''}
      <div class="ask-btns">${opts.noCancel ? '' : `<button type="button" class="btn ghost ask-no">${esc(opts.cancel || 'Cancel')}</button>`}<button type="button" class="btn primary ask-yes${opts.danger ? ' danger' : ''}">${esc(opts.ok || 'Yes')}</button></div></div>`;
    document.body.appendChild(el);
    open = { el, done, prev: document.activeElement };
    const inp = el.querySelector('.ask-in'), yes = el.querySelector('.ask-yes');
    const val = () => field ? inp.value : true;
    el.addEventListener('click', e => { if (e.target === el || e.target.closest('.ask-no')) close(null); else if (e.target.closest('.ask-yes')) close(val()); });
    el.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); close(null); }
      else if (e.key === 'Enter') { e.preventDefault(); close(val()); }
      else if (e.key === 'Tab') { const f = [...el.querySelectorAll('button, input')]; const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); }
      e.stopPropagation();
    });
    setTimeout(() => { if (inp) { inp.focus(); inp.select(); } else yes.focus(); }, 30);
  }
  return {
    sure(text, again, opts) {
      if (pass === text) { pass = null; return true; }
      show(text, opts || {}, null, v => { if (!v) return; pass = text; try { if (again) again(); } finally { pass = null; } });
      return false;
    },
    input(text, value, cb, opts) { show(text, opts || {}, { value, mode: (opts && opts.mode) || 'text' }, v => { if (v != null) cb(v); }); },
    /** a message with one OK button */
    note(text, title) { show(text, { title, ok: 'OK', noCancel: true }, null, () => {}); },
    isOpen: () => !!open
  };
})();

/** Send a host message to phones. to = 'all', 'g:<group>' or a character id. */
function sendMessage(to, text, from) {
  const u = {}; u['feed/' + uid('m')] = { to: [].concat(to), title: from || 'From the host', text, at: Date.now(), kind: 'msg' };
  Clock.log(u, 'msg', 'Message to ' + G.toLabel(to) + ': ' + text);
  DB.update(u);
}

/* ---- the oddities (easter eggs, Nov 26: STORY.eggs.list) ----
   Video-game style: each find pops up "Oddity unlocked · 3 of 17" once, and is counted.
   Each player's finds are kept with their sidequest progress (huntp/{id}/eggs/{key}, theirs alone).
   Host devices (previews, "open as them") never record anything. */
const Eggs = {
  cfg: () => (typeof STORY !== 'undefined' && STORY.eggs) || {},
  list: () => Eggs.cfg().list || {},
  has: key => !!Eggs.list()[key],
  total: () => Object.keys(Eggs.list()).length,
  found: (s, id) => Object.keys((((s || {}).huntp || {})[id] || {}).eggs || {}).filter(k => Eggs.has(k)),
  /** record a find once; true the first time. u = an update to add to (or null to save now) */
  find(me, key, u) {
    if (!me || !me.id || !Eggs.has(key) || Session.hostDevice()) return false;
    const s = DB.get(); if ((((s.huntp || {})[me.id] || {}).eggs || {})[key]) return false;
    const w = u || {}; w['huntp/' + me.id + '/eggs/' + key] = Date.now();
    Clock.log(w, 'game', `${me.name} found an oddity: ${Eggs.list()[key][0]}.`);
    if (!u) DB.update(w);
    return true;
  },
  /** find it and show it: the pop-up says "unlocked" the first time, and just shows the joke after that */
  unlock(me, key, u) {
    if (!Eggs.has(key)) return false;
    const fresh = Eggs.find(me, key, u), [title, text, diff] = Eggs.list()[key], stars = ' · ' + '★'.repeat(diff || 1) + '☆'.repeat(3 - (diff || 1));
    const n = me && me.id ? Eggs.found(DB.get(), me.id).length + (fresh && u ? 1 : 0) : 0;
    Eggs.pop(title, text, (fresh ? `Oddity unlocked · ${n} of ${Eggs.total()}` : 'Oddity') + stars);
    return fresh;
  },
  /** only the first time: for things seen over and over (a search result, a profile) */
  unlockOnce(me, key) { if (!me || !me.id || (((DB.get().huntp || {})[me.id] || {}).eggs || {})[key]) return false; return Eggs.unlock(me, key); },
  pop(title, text, kick) {
    const old = document.querySelector('.egg-pop'); if (old) old.remove();
    const d = document.createElement('div'); d.className = 'egg-pop'; d.setAttribute('role', 'status');
    d.innerHTML = `<i aria-hidden="true">★</i><div><small>${esc(kick || 'Oddity')}</small><b>${esc(title)}</b><span>${esc(text)}</span></div>`;
    d.addEventListener('click', () => d.remove());
    document.body.appendChild(d);
    setTimeout(() => d.classList.add('out'), 6500); setTimeout(() => d.remove(), 7100);
  }
};

/* ---------- the room-wide buzz (Dec 19) ----------
   At the night's big beats (story.js: a phase's `pulse`), or when the host presses "Buzz every phone",
   state.pulse = { at, title, text } is written once. Every phone shows a full-screen flash with the words,
   plays a short sound and (Android only: iPhones don't let web pages vibrate) buzzes, all at the same moment.
   A phone plays each pulse once (remembered per tab), and only if it's fresh, so opening a page later never
   replays an old one. Sound needs one earlier tap on the page, which every player has made by then. */
const Pulse = (() => {
  let ac = null, last = null, el = null;
  const unlock = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { } };
  ['pointerdown', 'keydown'].forEach(t => addEventListener(t, unlock, { passive: true }));
  const seen = () => { try { return Number(sessionStorage.getItem('vh:pulse') || 0); } catch (e) { return 0; } };
  const mark = at => { try { sessionStorage.setItem('vh:pulse', String(at)); } catch (e) { } };
  function sound() {
    if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime, tone = (type, f0, f1, vol, start, len) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
      o.frequency.setValueAtTime(f0, t + start); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + start + len * .7);
      g.gain.setValueAtTime(.0001, t + start); g.gain.exponentialRampToValueAtTime(vol, t + start + .02); g.gain.exponentialRampToValueAtTime(.0001, t + start + len);
      o.connect(g); g.connect(ac.destination); o.start(t + start); o.stop(t + start + len + .05);
    };
    tone('sine', 120, 40, .9, 0, 1.4);            /* a low boom */
    tone('triangle', 988, 0, .22, .08, 2.4);      /* and a bell over it */
    tone('triangle', 1480, 0, .08, .1, 1.8);
  }
  function style() {
    if (document.getElementById('vh-pulse-css')) return;
    const st = document.createElement('style'); st.id = 'vh-pulse-css';
    st.textContent = `.vh-pulse{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:24px;background:#050507;color:#f4ecd8;text-align:center;cursor:pointer;animation:vhpIn .18s ease-out}
.vh-pulse::before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 50% 46%,rgba(194,59,85,.95),rgba(142,22,48,.55) 38%,rgba(5,5,7,0) 72%);animation:vhpBeat .9s ease-in-out 3}
.vh-pulse>div{position:relative;max-width:520px}
.vh-pulse small{display:block;margin-bottom:14px;font:600 11px/1 system-ui,sans-serif;letter-spacing:.4em;text-transform:uppercase;color:#e7c87d}
.vh-pulse b{display:block;font:400 clamp(34px,10vw,64px)/1.05 'Bodoni Moda','Playfair Display',Georgia,serif;letter-spacing:-.01em;text-wrap:balance}
.vh-pulse p{margin:16px 0 0;font:italic 400 clamp(17px,4.6vw,22px)/1.4 'Instrument Serif',Georgia,serif;color:#e9dfc9}
.vh-pulse i{display:block;margin-top:34px;font:500 11px/1 system-ui,sans-serif;letter-spacing:.2em;text-transform:uppercase;font-style:normal;color:rgba(244,236,216,.5)}
.vh-pulse.out{opacity:0;transition:opacity .5s}
@keyframes vhpIn{from{opacity:0}to{opacity:1}}
@keyframes vhpBeat{0%,100%{opacity:.15}45%{opacity:1}}
@media (prefers-reduced-motion:reduce){.vh-pulse::before{animation:none;opacity:.7}}`;
    document.head.appendChild(st);
  }
  function close() { if (!el) return; const x = el; el = null; x.classList.add('out'); setTimeout(() => x.remove(), 500); }
  /** show one pulse on this phone now */
  function play(p) {
    style(); if (el) el.remove();
    el = document.createElement('div'); el.className = 'vh-pulse'; el.setAttribute('role', 'alert');
    el.innerHTML = `<div><small>${esc(CONFIG.TITLE)}</small><b>${esc(p.title || 'Look up.')}</b>${p.text ? `<p>${esc(p.text)}</p>` : ''}<i>Tap to close</i></div>`;
    el.addEventListener('click', close);
    document.body.appendChild(el);
    try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([400, 150, 400, 150, 700]); } catch (e) { }
    sound();
    clearTimeout(play.t); play.t = setTimeout(close, 7000);
  }
  /** the host: buzz every phone in the room */
  function send(title, text) { return DB.update({ pulse: { at: Date.now(), title: title || 'Look up.', text: text || '' } }); }
  /** phones: play each new pulse once. Fresh = within 90 seconds (phone clocks drift a little). */
  function watch() {
    DB.on(s => {
      const p = s && s.pulse; if (!p || !p.at || p.at === last) return; last = p.at;
      if (p.at <= seen() || Math.abs(Date.now() - p.at) > 90000) return;
      mark(p.at); play(p);
    });
  }
  return { play, send, watch, unlock };
})();

/* ---------- preview sandbox (Dec 19) ----------
   A preview code word (STORY.demo, for Jacob's bosses) runs the page on the local database under its own name,
   on that phone only (boot.js sets window.VH_DEMO to the list of preview views). Its night is already running at
   Act I, so the shops, bank and games all work; nothing reaches the live game and nobody else ever sees it.
   The ribbon at the bottom says so, and switches between the three views (guest, FBI, heist crew), which all
   share the one sandbox night: post on Bebbit as the guest, then see it as the FBI. */
if (window.VH_DEMO) {
  try {
    const s = DB.fresh();
    if (!s.clock || typeof s.clock.i !== 'number' || s.clock.i < 0) {
      DB.update({
        clock: { i: 1, startedAt: Date.now(), len: Clock.mins(s, 1) * 60000, paused: false, pausedAt: 0 },
        'feed/preview_hi': { to: ['all'], title: 'Private preview', text: 'Welcome to The Vanishing Hour. The night is running just for you: buy, post, bet and snoop all you like. Nothing you do here reaches the real game, and nobody else can see it.', at: Date.now(), kind: 'msg' }
      });
    }
  } catch (e) { console.warn('[preview]', e); }
  const views = Array.isArray(window.VH_DEMO) ? window.VH_DEMO : [];
  const curId = () => { const w = Who.now(); return w && w.id; };
  function sheet() {
    if (document.getElementById('vh-preview-sheet')) return;
    const d = document.createElement('div'); d.id = 'vh-preview-sheet';
    d.style.cssText = 'position:fixed;inset:0;z-index:10001;display:flex;align-items:flex-end;justify-content:center;background:rgba(5,5,8,.55)';
    d.innerHTML = `<div style="width:min(440px,100%);margin:0 10px calc(10px + env(safe-area-inset-bottom));padding:18px 16px 12px;border-radius:18px;background:#fff;color:#1d1a24;font:15px/1.4 system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.4)">
      <b style="display:block;font-size:17px">Switch view</b><span style="display:block;margin:2px 0 12px;color:#6a6473;font-size:13px">Same night, seen by a different player. Each view has its own short tour.</span>
      ${views.map(v => `<button type="button" data-pv="${esc(v.code)}" style="display:flex;width:100%;align-items:center;gap:12px;margin:0 0 8px;padding:12px 14px;border:1.5px solid ${v.id === curId() ? '#8e1630' : '#e4e0ea'};border-radius:12px;background:${v.id === curId() ? '#fbf1f3' : '#fff'};color:inherit;font:inherit;text-align:left;cursor:pointer"><span style="flex:1"><b style="display:block">${esc(v.label)}${v.id === curId() ? ' · now' : ''}</b><span style="color:#6a6473;font-size:13px">${esc(v.world)}${G.byId(v.id) ? ' · as ' + esc(G.byId(v.id).name) : ''}</span></span><span aria-hidden="true" style="color:#8e1630">›</span></button>`).join('')}
      <button type="button" data-pv-close style="width:100%;margin-top:2px;padding:10px;border:0;background:none;color:#6a6473;font:inherit;cursor:pointer">Close</button></div>`;
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-pv]');
      if (b) { if (views.find(v => v.code === b.dataset.pv && v.id === curId())) return d.remove(); if (typeof Boot !== 'undefined' && Boot.remember) Boot.remember('player', b.dataset.pv); else { sessionStorage.setItem('vh:code', normCode(b.dataset.pv)); try { localStorage.setItem('vh:last', normCode(b.dataset.pv)); } catch (x) { } } location.href = (window.ROOT || '') + 'app.html'; return; }
      if (e.target === d || e.target.closest('[data-pv-close]')) d.remove();
    });
    document.body.appendChild(d);
  }
  const ribbon = () => {
    if (document.getElementById('vh-preview')) return;
    const r = document.createElement(views.length > 1 ? 'button' : 'div'); r.id = 'vh-preview';
    r.innerHTML = 'Preview · nothing is saved' + (views.length > 1 ? ' · <u style="text-underline-offset:2px">Switch view</u> ⇄' : '');
    r.style.cssText = 'position:fixed;left:50%;bottom:calc(74px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:9999;padding:7px 14px;border:0;border-radius:999px;background:rgba(142,22,48,.94);color:#fff;font:600 12px/1.3 system-ui,sans-serif;letter-spacing:.03em;white-space:nowrap;box-shadow:0 2px 12px rgba(0,0,0,.35);' + (views.length > 1 ? 'cursor:pointer' : 'pointer-events:none');
    if (views.length > 1) r.addEventListener('click', sheet);
    document.body.appendChild(r);
  };
  if (document.body) ribbon(); else document.addEventListener('DOMContentLoaded', ribbon);
}
