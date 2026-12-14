const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const THEMES = {
  silk: ['#a78bfa', '#f472b6'],
  ocean: ['#38bdf8', '#818cf8'],
  rose: ['#fb7185', '#f59e0b'],
  mint: ['#34d399', '#22d3ee'],
  mono: ['#e5e7eb', '#94a3b8'],
};
const GENRES = [
  ['Your mix', null], ['Europop', 'europop hits'], ['Eurodance 90s', 'eurodance 90s hits'], ['Nightcore', 'nightcore europop'],
  ['Speed up', 'speed up songs'], ['Italo dance', 'italo dance hits'], ['Hands up', 'hands up dance'], ['Vengaboys', 'vengaboys'],
  ['Latin dance', 'latin dance pop hits'],
];
const MIX = ['europop hits', 'eurodance 90s hits', 'nightcore europop', 'vengaboys', 'gigi d agostino l amour toujours', 'marina primadonna nightcore', 'paradisio bailando', 'speed up europop'];
const bad = new Set(); // videos that refused to play (embedding disabled)
let favs = [];
const isFav = (id) => favs.some((f) => f.id === id);

let S = {};
let results = [], queue = [], idx = -1;
let player = null, ready = false, pendingId = null;
let playing = false, shuffle = false, repeat = 'off';
let seeking = false, curTime = 0, dur = 0;

const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
const cur = () => queue[idx] || null;

// ---------- settings ----------
function applySettings(s) {
  S = s;
  const r = document.documentElement.style;
  r.setProperty('--a', s.accent);
  r.setProperty('--a2', s.accent2);
  r.setProperty('--blur', s.blur + 'px');
  document.body.classList.toggle('nospin', !s.spinCd);
  $('#vbox').classList.toggle('off', !s.showVideo);
  for (const el of $$('[data-set]')) {
    const v = s[el.dataset.set];
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  }
  if (player && ready && typeof s.volume === 'number') { player.setVolume(s.volume); }
  $('#vol').value = s.volume; paintRange($('#vol'));
}
function bindSettings() {
  $('#themes').innerHTML = Object.keys(THEMES).map((k) => `<button class="chip" data-theme="${k}" style="--c1:${THEMES[k][0]};--c2:${THEMES[k][1]}">${k}</button>`).join('');
  $('#themes').onclick = (e) => {
    const k = e.target.dataset.theme; if (!k) return;
    api.setSetting('theme', k); api.setSetting('accent', THEMES[k][0]); api.setSetting('accent2', THEMES[k][1]);
  };
  for (const el of $$('[data-set]')) {
    el.addEventListener('input', () => {
      const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
      api.setSetting(el.dataset.set, v);
    });
  }
}
function paintRange(el) { el.style.setProperty('--p', (el.value / el.max) * 100 + '%'); }

// ---------- navigation ----------
function showView(name) {
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
  $$('.nav').forEach((n) => n.classList.toggle('active', n.dataset.view === name));
}
$$('.nav').forEach((n) => (n.onclick = () => showView(n.dataset.view)));

// ---------- search ----------
function card(t, i) {
  const playingNow = cur() && cur().id === t.id ? ' playing' : '';
  return `<div class="card${playingNow}" data-i="${i}"><div class="th"><img loading="lazy" src="${t.thumb}" alt=""><span class="dur">${esc(t.duration)}</span><button class="add" data-add="${i}" title="Add to queue">+</button><button class="fav${isFav(t.id) ? ' on' : ''}" data-fav="${i}" title="Favorite">${isFav(t.id) ? '♥' : '♡'}</button></div><div class="ct">${esc(t.title)}</div><div class="ca">${esc(t.artist)}</div></div>`;
}
function renderResults() {
  $('#results').innerHTML = results.length ? results.map(card).join('') : '<div class="empty">No results.</div>';
}
async function doSearch(q, title) {
  showView('search');
  $('#resultsTitle').textContent = title || `Results for "${q}"`;
  $('#results').innerHTML = '<div class="empty">Searching…</div>';
  const r = await api.search(q);
  if (r && r.error) { $('#results').innerHTML = `<div class="empty">Search failed: ${esc(r.error)}</div>`; return; }
  results = r.filter((t) => !bad.has(t.id)); renderResults();
}
$('#searchForm').onsubmit = (e) => { e.preventDefault(); const q = $('#q').value.trim(); if (q) doSearch(q); };
$('#genres').innerHTML = GENRES.map((g, i) => `<button class="chip" data-g="${i}">${g[0]}</button>`).join('');
$('#genres').onclick = (e) => { const b = e.target.closest('[data-g]'); if (!b) return; const g = GENRES[+b.dataset.g]; g[1] ? doSearch(g[1], g[0]) : loadMix(); };

async function loadMix() {
  showView('search');
  $('#resultsTitle').textContent = 'Your mix';
  $('#results').innerHTML = '<div class="empty">Loading your mix…</div>';
  const lists = await Promise.all(MIX.map((q) => api.search(q).catch(() => [])));
  const ok = lists.filter((l) => Array.isArray(l));
  if (!ok.some((l) => l.length)) {
    const e = lists.find((l) => l && l.error);
    $('#results').innerHTML = `<div class="empty">Couldn't load songs${e ? ': ' + esc(e.error) : ''}. Check your internet and try a chip above.</div>`; return;
  }
  const seen = new Set(), mix = [];
  for (let i = 0; i < 8; i++) for (const l of ok) { const t = l[i]; if (t && !seen.has(t.id) && !bad.has(t.id)) { seen.add(t.id); mix.push(t); } }
  results = mix.slice(0, 40); renderResults();
}

// ---------- favorites ----------
function saveFavs() { api.setFavs(favs); }
function toggleFav(t) {
  if (!t) return;
  if (isFav(t.id)) favs = favs.filter((f) => f.id !== t.id);
  else favs.unshift({ id: t.id, title: t.title, artist: t.artist, duration: t.duration, thumb: t.thumb });
  saveFavs(); renderResults(); paintBarFav(); renderYourRow();
}
function paintBarFav() { const t = cur(), b = $('#barFav'); const on = !!t && isFav(t.id); b.classList.toggle('on', on); b.textContent = on ? '♥' : '♡'; }
$('#barFav').onclick = () => toggleFav(cur());
function showFavs() {
  showView('search');
  $('#resultsTitle').textContent = 'Favorites';
  results = favs.slice();
  if (!results.length) { $('#results').innerHTML = '<div class="empty">No favorites yet. Tap the heart on a song.</div>'; return; }
  renderResults();
}
api.getFavs().then((f) => { favs = f || []; renderResults(); paintBarFav(); renderYourRow(); });
$('#results').onclick = (e) => {
  const fv = e.target.closest('[data-fav]');
  if (fv) { toggleFav(results[+fv.dataset.fav]); e.stopPropagation(); return; }
  const add = e.target.closest('[data-add]');
  if (add) { const t = results[+add.dataset.add]; queue.push(t); renderQueue(); toast('Added to queue'); e.stopPropagation(); return; }
  const c = e.target.closest('.card'); if (!c) return;
  queue = results.slice(); play(+c.dataset.i);
};

// ---------- queue ----------
function renderQueue() {
  $('#queueList').innerHTML = queue.length ? queue.map((t, i) => `<div class="qi${i === idx ? ' cur' : ''}" data-i="${i}"><img src="${t.thumb}" alt=""><div class="m"><div>${esc(t.title)}</div><div>${esc(t.artist)}</div></div><button class="x" data-x="${i}">✕</button></div>`).join('') : '<div class="empty">Your queue is empty. Click a song to start.</div>';
}
$('#queueList').onclick = (e) => {
  const x = e.target.closest('[data-x]');
  if (x) { const i = +x.dataset.x; queue.splice(i, 1); if (i < idx) idx--; else if (i === idx) { idx = Math.min(idx, queue.length - 1); if (queue.length) play(idx); } renderQueue(); return; }
  const q = e.target.closest('.qi'); if (q) play(+q.dataset.i);
};

// ---------- YouTube player ----------
const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
window.onYouTubeIframeAPIReady = () => {
  player = new YT.Player('yt', {
    width: '100%', height: '100%',
    playerVars: { autoplay: 1, controls: 0, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, origin: location.origin },
    events: {
      onReady: () => { ready = true; player.setVolume(S.volume ?? 80); if (pendingId) { player.loadVideoById(pendingId); pendingId = null; } },
      onStateChange: (e) => {
        if (e.data === 1) setPlaying(true);
        else if (e.data === 2) setPlaying(false);
        else if (e.data === 0) { setPlaying(false); onEnded(); }
      },
      onError: () => { const t = cur(); if (t) { bad.add(t.id); results = results.filter((r) => r.id !== t.id); renderResults(); } toast("This one can't be played in apps - skipping"); next(true); },
    },
  });
};

function play(i) {
  if (i < 0 || i >= queue.length) return;
  idx = i;
  const t = queue[i];
  if (ready) player.loadVideoById(t.id); else pendingId = t.id;
  $('#nowTitle').textContent = t.title;
  $('#nowArtist').textContent = t.artist;
  $('#barTitle').textContent = t.title;
  $('#barArtist').textContent = t.artist;
  $('#bigArt').src = t.thumb; $('#miniArt').src = t.thumb;
  document.title = t.title + ' - Marshall Music';
  curTime = 0; dur = 0;
  renderQueue(); renderResults(); paintBarFav();
  pushState();
}
function setPlaying(p) {
  playing = p;
  document.body.classList.toggle('paused', !p);
  $('#icoPlay').style.display = p ? 'none' : '';
  $('#icoPause').style.display = p ? '' : 'none';
  pushState();
}
function toggle() {
  if (!cur()) { if (results.length) { queue = results.slice(); play(0); } return; }
  if (!ready) return;
  playing ? player.pauseVideo() : player.playVideo();
}
let extending = false;
async function extendQueue() {
  const t = cur(); if (!t || extending) return false;
  extending = true;
  try {
    const base = t.title.replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, ' ').replace(/\s+/g, ' ').trim();
    const nc = /nightcore|speed|sped/i.test(t.title) ? ' nightcore' : '';
    const have = new Set(queue.map((q) => q.id));
    const mins = (d) => { const p = String(d || '0:0').split(':').map(Number); return p.length >= 3 ? 999 : (p[0] || 0); };
    for (const q of [(base + nc).slice(0, 70), 'europop hits', 'eurodance 90s hits']) {
      const r = await api.search(q);
      const fresh = (Array.isArray(r) ? r : []).filter((x) => !have.has(x.id) && !bad.has(x.id) && mins(x.duration) <= 8).slice(0, 12);
      if (fresh.length) { queue.push(...fresh); renderQueue(); return true; }
    }
    return false;
  } catch { return false; } finally { extending = false; }
}
function next(auto) {
  if (!queue.length) return;
  if (shuffle && queue.length > 1) { let j; do { j = Math.floor(Math.random() * queue.length); } while (j === idx); return play(j); }
  if (idx + 1 < queue.length) return play(idx + 1);
  if (auto && repeat === 'off' && S.autoplay !== false) { extendQueue().then((ok) => { if (ok) play(idx + 1); }); return; }
  if (repeat === 'all' || !auto) return play(0);
}
function prev() {
  if (!queue.length) return;
  if (curTime > 4 && ready) { player.seekTo(0, true); return; }
  play(idx > 0 ? idx - 1 : queue.length - 1);
}
function onEnded() {
  if (repeat === 'one') { play(idx); return; }
  next(true);
}

$('#btnPlay').onclick = toggle;
$('#btnNext').onclick = () => next(false);
$('#btnPrev').onclick = prev;
$('#btnShuffle').onclick = () => { shuffle = !shuffle; $('#btnShuffle').classList.toggle('on', shuffle); };
$('#btnRepeat').onclick = () => {
  repeat = repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off';
  $('#btnRepeat').classList.toggle('on', repeat !== 'off');
  $('#btnRepeat').classList.toggle('one', repeat === 'one');
};
$('#seek').addEventListener('input', () => { seeking = true; paintRange($('#seek')); $('#tCur').textContent = fmt(($('#seek').value / 1000) * dur); });
$('#seek').addEventListener('change', () => { if (ready && dur) player.seekTo(($('#seek').value / 1000) * dur, true); seeking = false; });
$('#vol').addEventListener('input', () => { const v = +$('#vol').value; paintRange($('#vol')); if (ready) player.setVolume(v); api.setSetting('volume', v); });
document.addEventListener('keydown', (e) => { if (e.code === 'Space' && !/INPUT|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); toggle(); } });
api.onCmd((c) => { if (c === 'toggle') toggle(); else if (c === 'next') next(false); else if (c === 'prev') prev(); });

// ---------- state -> taskbar widget ----------
function pushState() {
  const t = cur();
  api.sendState({ title: t ? t.title : '', artist: t ? t.artist : '', thumb: t ? t.thumb : '', playing, time: curTime, duration: dur });
}
setInterval(() => {
  if (!ready || !player.getCurrentTime) return;
  try {
    curTime = player.getCurrentTime() || 0;
    dur = player.getDuration() || 0;
  } catch { return; }
  if (!seeking && dur) {
    $('#seek').value = Math.round((curTime / dur) * 1000); paintRange($('#seek'));
    $('#tCur').textContent = fmt(curTime);
  }
  $('#tDur').textContent = fmt(dur);
  pushState();
}, 500);

// ---------- visualizer (animated bars driven by the play state) ----------
const N = 56, lv = new Array(N).fill(0);
const viz = $('#viz'), vctx = viz.getContext('2d');
function sizeViz() { const r = window.devicePixelRatio || 1; viz.width = viz.clientWidth * r; viz.height = viz.clientHeight * r; }
window.addEventListener('resize', sizeViz); sizeViz();
function frame(ms) {
  const t = ms / 1000;
  const beat = Math.pow((Math.sin(t * Math.PI * 2 * 1.9) + 1) / 2, 4);
  for (let i = 0; i < N; i++) {
    const x = i / N;
    let tg = 0.03;
    if (playing) {
      const v = (Math.sin(t * 3.1 + i * 0.55) + Math.sin(t * 5.3 + i * 1.3) * 0.7 + Math.sin(t * 1.3 + i * 0.21) * 0.9) / 2.6 * 0.5 + 0.5;
      tg = Math.min(1, v * (1 - x * 0.45) * 0.8 + beat * 0.35 * (1 - x));
    }
    lv[i] += (tg - lv[i]) * 0.18;
  }
  if ($('#view-now').classList.contains('active')) {
    const W = viz.width, H = viz.height, bw = W / N;
    vctx.clearRect(0, 0, W, H);
    const g = vctx.createLinearGradient(0, H, 0, 0);
    g.addColorStop(0, S.accent || '#a78bfa'); g.addColorStop(1, S.accent2 || '#f472b6');
    vctx.fillStyle = g;
    for (let i = 0; i < N; i++) {
      const h = Math.max(4, lv[i] * H);
      vctx.beginPath();
      vctx.roundRect(i * bw + bw * 0.18, H - h, bw * 0.64, h, bw * 0.3);
      vctx.fill();
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- updates ----------
let upd = { status: 'idle' };
function applyUpdate(u) {
  const was = upd.status;
  upd = u;
  const v = u.version ? 'v' + u.version : '';
  const txt = {
    idle: `Marshall Music ${v}`,
    dev: `Dev mode ${v} (updates work in the installed app)`,
    checking: `Checking for updates… ${v}`,
    uptodate: `You're on the latest version ${v}`,
    downloading: `Downloading v${u.next || ''}… ${u.percent || 0}%`,
    ready: `v${u.next || ''} is ready`,
    error: `Update check failed: ${u.error || 'unknown error'}`,
  }[u.status] || v;
  $('#updText').textContent = txt;
  $('#updBtn').textContent = u.status === 'ready' ? 'Restart & update' : 'Check for updates';
  if (u.status === 'ready' && was !== 'ready') toast(`Update v${u.next} ready - install it in Customize`);
}
$('#updBtn').onclick = () => (upd.status === 'ready' ? api.installUpdate() : api.checkUpdate());
api.getUpdate().then(applyUpdate);
api.onUpdate(applyUpdate);

// ---------- boot ----------
bindSettings();
api.getSettings().then((s) => { applySettings(s); });
api.onSettings(applySettings);
renderQueue();

// ---------- YouTube account ----------
let signedIn = false;
const YOUR = [['home', 'For you'], ['liked', 'Liked videos'], ['subs', 'Subscriptions']];
function renderYourRow() {
  $('#yourRow').innerHTML = `<button class="chip" data-favs="1">♥ Favorites${favs.length ? ' (' + favs.length + ')' : ''}</button>` +
    (signedIn ? YOUR.map(([k, l]) => `<button class="chip" data-feed="${k}" data-l="${l}">${l}</button>`).join('') : '');
}
function applyAuth(a) {
  signedIn = !!a.signedIn;
  $('#acctText').textContent = signedIn ? 'Signed in to YouTube' : 'Not signed in';
  $('#acctBtn').textContent = signedIn ? 'Sign out' : 'Sign in';
  renderYourRow();
}
async function loadFeed(kind, label) {
  showView('search');
  $('#resultsTitle').textContent = label;
  $('#results').innerHTML = `<div class="empty">Loading ${esc(label)}…</div>`;
  const r = await api.feed(kind);
  if (r && r.error) { $('#results').innerHTML = `<div class="empty">Couldn't load ${esc(label)}: ${esc(r.error)}</div>`; return; }
  if (!r.length) { $('#results').innerHTML = '<div class="empty">Nothing found here yet.</div>'; return; }
  results = r; renderResults();
}
$('#yourRow').onclick = (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.favs) return showFavs();
  loadFeed(b.dataset.feed, b.dataset.l);
};
$('#acctBtn').onclick = () => (signedIn ? api.logout() : startSignIn());
let authUrl = 'https://www.google.com/device';
function startSignIn() {
  $('#authCode').textContent = '----';
  $('#authMsg').textContent = 'Getting your code…';
  $('#authModal').hidden = false;
  api.login();
}
$('#authOpen').onclick = () => api.openVerify(authUrl);
$('#authCopy').onclick = () => { navigator.clipboard.writeText($('#authCode').textContent).catch(() => {}); toast('Code copied'); };
$('#authCancel').onclick = () => { api.cancelLogin(); $('#authModal').hidden = true; };
api.onAuthFlow((ev) => {
  if (ev.state === 'code') {
    authUrl = ev.url;
    $('#authCode').textContent = ev.code;
    $('#authMsg').textContent = 'Click the button, type this code on the Google page, and approve.';
    api.openVerify(ev.url);
  } else if (ev.state === 'done' || ev.state === 'cancelled') {
    $('#authModal').hidden = true;
  } else if (ev.state === 'error') {
    $('#authCode').textContent = '!';
    $('#authMsg').textContent = ev.message;
  }
});
api.onAuth((a) => {
  applyAuth(a);
  if (a.signedIn) loadFeed('home', 'For you'); else loadMix();
});
api.getAuth().then((a) => {
  applyAuth(a);
  if (a.signedIn) loadFeed('home', 'For you'); else loadMix();
});
