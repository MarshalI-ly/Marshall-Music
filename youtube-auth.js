// Google "device code" sign-in + YouTube Data API feeds.
const { app, safeStorage, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const cfg = require('./google-config');

const SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';
const tokenFile = () => path.join(app.getPath('userData'), 'google-auth.bin');
const configured = () => cfg.clientId && !/PASTE_/.test(cfg.clientId) && cfg.clientSecret && !/PASTE_/.test(cfg.clientSecret);

let refreshToken = null;
let access = { token: null, exp: 0 };
let pending = null; // { cancelled }

// ---------- token storage ----------
function saveToken() {
  try {
    if (!refreshToken) return fs.rmSync(tokenFile(), { force: true });
    const buf = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(refreshToken) : Buffer.from(refreshToken, 'utf8');
    fs.writeFileSync(tokenFile(), buf);
  } catch {}
}
function loadToken() {
  try {
    const buf = fs.readFileSync(tokenFile());
    refreshToken = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8');
  } catch { refreshToken = null; }
}
const isSignedIn = () => !!refreshToken;

async function post(url, params) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  return r.json().catch(() => ({}));
}

async function accessToken() {
  if (access.token && Date.now() < access.exp - 30000) return access.token;
  if (!refreshToken) throw new Error('Sign in with YouTube first');
  const j = await post('https://oauth2.googleapis.com/token', {
    client_id: cfg.clientId, client_secret: cfg.clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token',
  });
  if (!j.access_token) {
    if (j.error === 'invalid_grant') { refreshToken = null; saveToken(); throw new Error('Sign-in expired - please sign in again'); }
    throw new Error(j.error_description || j.error || 'Could not refresh sign-in');
  }
  access = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return access.token;
}

// ---------- device flow ----------
// onEvent receives: {state:'code', code, url, expires} | {state:'done'} | {state:'error', message} | {state:'cancelled'}
async function startLogin(onEvent) {
  if (!configured()) return onEvent({ state: 'error', message: 'Google client ID is not set up yet. See "One-time Google setup" in the README (google-config.js).' });
  if (pending) pending.cancelled = true;
  const me = (pending = { cancelled: false });
  try {
    const d = await post('https://oauth2.googleapis.com/device/code', { client_id: cfg.clientId, scope: SCOPE });
    if (!d.device_code) return onEvent({ state: 'error', message: d.error_description || d.error || 'Google did not give a code' });
    onEvent({ state: 'code', code: d.user_code, url: d.verification_url || 'https://www.google.com/device', expires: Date.now() + d.expires_in * 1000 });
    let wait = (d.interval || 5) * 1000;
    const end = Date.now() + d.expires_in * 1000;
    while (!me.cancelled && Date.now() < end) {
      await new Promise((r) => setTimeout(r, wait));
      if (me.cancelled) break;
      const j = await post('https://oauth2.googleapis.com/token', {
        client_id: cfg.clientId, client_secret: cfg.clientSecret, device_code: d.device_code,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      });
      if (j.refresh_token) {
        refreshToken = j.refresh_token;
        access = { token: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
        saveToken();
        pending = null;
        return onEvent({ state: 'done' });
      }
      if (j.error === 'authorization_pending') continue;
      if (j.error === 'slow_down') { wait += 5000; continue; }
      if (j.error === 'access_denied') return onEvent({ state: 'error', message: 'Sign-in was denied.' });
      if (j.error) return onEvent({ state: 'error', message: j.error_description || j.error });
    }
    if (me.cancelled) return onEvent({ state: 'cancelled' });
    onEvent({ state: 'error', message: 'The code expired. Try again.' });
  } catch (e) {
    onEvent({ state: 'error', message: String((e && e.message) || e) });
  } finally {
    if (pending === me) pending = null;
  }
}
function cancelLogin() { if (pending) pending.cancelled = true; }
function openVerify(url) { shell.openExternal(url || 'https://www.google.com/device'); }
function logout() {
  cancelLogin();
  if (refreshToken) post('https://oauth2.googleapis.com/revoke', { token: refreshToken }).catch(() => {});
  refreshToken = null; access = { token: null, exp: 0 }; saveToken();
}

// ---------- YouTube Data API ----------
async function yt(pathAndQuery) {
  const t = await accessToken();
  const r = await fetch('https://www.googleapis.com/youtube/v3/' + pathAndQuery, { headers: { Authorization: 'Bearer ' + t } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const msg = (j.error && (j.error.message || j.error.status)) || ('HTTP ' + r.status);
    if (r.status === 403 && /quota/i.test(msg)) throw new Error('YouTube API daily limit reached, try tomorrow');
    if (r.status === 403 && /not been used|disabled/i.test(msg)) throw new Error('Turn on "YouTube Data API v3" in your Google Cloud project');
    throw new Error(msg);
  }
  return j;
}
function isoDur(s) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(s || '');
  if (!m) return '';
  const sec = (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
  if (!sec) return '';
  const h = Math.floor(sec / 3600), mi = Math.floor((sec % 3600) / 60), se = sec % 60;
  return (h ? h + ':' + String(mi).padStart(2, '0') : mi) + ':' + String(se).padStart(2, '0');
}
const mapV = (v) => ({
  id: v.id, title: (v.snippet && v.snippet.title) || 'Untitled', artist: (v.snippet && v.snippet.channelTitle) || '',
  duration: isoDur(v.contentDetails && v.contentDetails.duration),
  thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
});
async function hydrate(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const j = await yt('videos?part=snippet,contentDetails&maxResults=50&id=' + ids.slice(i, i + 50).join(','));
    out.push(...(j.items || []).map(mapV));
  }
  const order = new Map(ids.map((id, i) => [id, i]));
  return out.sort((a, b) => order.get(a.id) - order.get(b.id));
}
async function liked() {
  const j = await yt('videos?part=snippet,contentDetails&myRating=like&maxResults=50');
  return (j.items || []).map(mapV).filter((v) => v.duration);
}
async function subs() {
  const s = await yt('subscriptions?part=snippet&mine=true&maxResults=50&order=relevance');
  const chans = (s.items || []).map((i) => i.snippet.resourceId.channelId).filter(Boolean).slice(0, 25);
  const lists = await Promise.all(chans.map((c) =>
    yt('playlistItems?part=contentDetails&maxResults=4&playlistId=' + c.replace(/^UC/, 'UU')).then((j) => j.items || []).catch(() => [])));
  const items = lists.flat().sort((a, b) => (b.contentDetails.videoPublishedAt || '').localeCompare(a.contentDetails.videoPublishedAt || ''));
  return (await hydrate(items.slice(0, 48).map((i) => i.contentDetails.videoId))).filter((v) => v.duration);
}
async function getFeed(kind) {
  try {
    if (!isSignedIn()) return { error: 'Sign in with YouTube first' };
    if (kind === 'liked') return await liked();
    if (kind === 'subs') return await subs();
    if (kind === 'history') return { error: "YouTube doesn't let apps read watch history" };
    if (kind === 'home') {
      const [a, b] = await Promise.all([liked().catch(() => []), subs().catch(() => [])]);
      const seen = new Set(), mix = [];
      for (let i = 0; i < Math.max(a.length, b.length); i++) for (const v of [b[i], a[i]]) if (v && !seen.has(v.id)) { seen.add(v.id); mix.push(v); }
      return mix.slice(0, 48);
    }
    return [];
  } catch (e) {
    return { error: String((e && e.message) || e) };
  }
}

module.exports = { loadToken, isSignedIn, startLogin, cancelLogin, openVerify, logout, getFeed, configured };
