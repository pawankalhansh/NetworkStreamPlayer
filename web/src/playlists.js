// M3U playlists: parsing, downloading and storage.
//
// Playlist info is small and lives in localStorage; channel lists can hold thousands of
// entries, so they go in IndexedDB (localStorage tops out around 5 MB).
//
// Channel = { name, url, logo, group, drm? }
// drm     = { scheme: 'widevine'|'playready'|'clearkey', licenseUrl?, clearkeys?: {kid: key} }
//           (clearkeys: base64url key id -> base64url key, the form EME uses)

const LIST_KEY = 'nsp.playlists';
const FAV_KEY = 'nsp.favorites';

export const UPDATE_INTERVALS = [
  [0, 'Never'],
  [6, 'Every 6 hours'],
  [12, 'Every 12 hours'],
  [24, 'Every day'],
  [72, 'Every 3 days'],
  [168, 'Every week'],
];

// ---------- parsing ----------

/** @returns {{ name: string, url: string, logo: string, group: string, drm?: object }[]} */
export function parseM3U(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const channels = [];
  let info = null;
  let props = {};
  let group = '';

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#EXTINF')) {
      info = parseExtinf(line);
    } else if (line.startsWith('#EXTGRP:')) {
      group = line.slice(8).trim();
    } else if (line.startsWith('#KODIPROP:')) {
      const [k, ...v] = line.slice(10).split('=');
      props[k.trim().toLowerCase()] = v.join('=').trim();
    } else if (!line.startsWith('#')) {
      // Kodi style "url|Referer=...&User-Agent=..." : the browser can't send those headers
      const url = line.split('|')[0].trim();
      if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
        const ch = {
          name: info?.name || url,
          url,
          logo: info?.attrs['tvg-logo'] || '',
          group: info?.attrs['group-title'] || group || '',
        };
        const drm = drmFromKodiProps(props);
        if (drm) ch.drm = drm;
        channels.push(ch);
      }
      info = null;
      props = {};
      group = '';
    }
  }
  return channels;
}

function parseExtinf(line) {
  // #EXTINF:-1 tvg-logo="a,b.png" group-title="News",Channel Name  (commas may sit inside quotes)
  let inQuote = false;
  let split = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') inQuote = !inQuote;
    else if (line[i] === ',' && !inQuote) { split = i; break; }
  }
  const head = split >= 0 ? line.slice(0, split) : line;
  const name = split >= 0 ? line.slice(split + 1).trim() : '';
  const attrs = {};
  for (const m of head.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[m[1].toLowerCase()] = m[2];
  return { name: name || attrs['tvg-name'] || '', attrs };
}

function drmFromKodiProps(p) {
  const type = (p['inputstream.adaptive.license_type'] || '').toLowerCase();
  const key = p['inputstream.adaptive.license_key'] || '';
  if (!type && !key) return null;
  const scheme = type.includes('widevine') ? 'widevine'
    : type.includes('playready') ? 'playready'
    : 'clearkey';
  if (/^https?:\/\//i.test(key)) return { scheme, licenseUrl: key.split('|')[0] };
  if (scheme === 'clearkey') {
    const clearkeys = parseClearKeys(key);
    if (clearkeys) return { scheme, clearkeys };
  }
  return null;
}

/**
 * Accepts "kid:key" pairs in hex (several separated by commas, spaces or new lines)
 * or a JSON license {"keys":[{"kid":"..","k":".."}]}. Returns null if nothing usable.
 */
export function parseClearKeys(text) {
  text = (text || '').trim();
  if (!text) return null;
  const out = {};
  if (text.startsWith('{')) {
    try {
      for (const k of JSON.parse(text).keys || []) if (k.kid && k.k) out[toB64url(k.kid)] = toB64url(k.k);
    } catch { return null; }
  } else {
    for (const pair of text.split(/[\s,]+/)) {
      const [kid, key] = pair.split(':').map((s) => s?.replace(/-/g, '').trim());
      if (/^[0-9a-f]{32}$/i.test(kid || '') && /^[0-9a-f]{32}$/i.test(key || '')) out[hexToB64url(kid)] = hexToB64url(key);
    }
  }
  return Object.keys(out).length ? out : null;
}

/** The clearkeys map back to "kid:key" hex lines, for showing in a form. */
export function clearKeysToText(clearkeys) {
  return Object.entries(clearkeys || {}).map(([k, v]) => `${b64urlToHex(k)}:${b64urlToHex(v)}`).join('\n');
}

function hexToB64url(hex) {
  const bytes = hex.match(/../g).map((h) => parseInt(h, 16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function toB64url(s) {
  return /^[0-9a-f]{32}$/i.test(s) ? hexToB64url(s) : s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlToHex(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return [...bin].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
}

// ---------- downloading ----------

export async function downloadPlaylist(url) {
  let res;
  try {
    res = await fetch(url, { cache: 'no-store' });
  } catch {
    throw new Error(
      "Couldn't download the playlist. The server probably doesn't allow browser access (CORS). " +
      'Save the .m3u file and add it with "Choose File" instead.'
    );
  }
  if (!res.ok) throw new Error(`Couldn't download the playlist (HTTP ${res.status}).`);
  return checkPlaylist(await res.text());
}

export function checkPlaylist(text) {
  if (/#EXT-X-(TARGETDURATION|STREAM-INF|MEDIA-SEQUENCE)/.test(text)) {
    throw new Error('This is a single HLS stream, not a channel playlist. Play it with "Play Stream" instead.');
  }
  const channels = parseM3U(text);
  if (!channels.length) throw new Error('No channels found. Is this an M3U playlist?');
  return channels;
}

// ---------- IndexedDB (channel lists) ----------

let dbPromise;
function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('nsp', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('channels');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
async function idb(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction('channels', mode);
    const req = fn(tx.objectStore('channels'));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}

export const getChannels = async (id) => (await idb('readonly', (s) => s.get(id))) ?? [];
const putChannels = (id, list) => idb('readwrite', (s) => s.put(list, id));
const deleteChannels = (id) => idb('readwrite', (s) => s.delete(id));

// ---------- playlist list ----------

function read(key) {
  try { const v = JSON.parse(localStorage.getItem(key)); return Array.isArray(v) ? v : []; } catch { return []; }
}

/** @returns {{ id, name, url, file?: string, interval: number, updatedAt: number, count: number, error?: string }[]} */
export const getPlaylists = () => read(LIST_KEY);
export const getPlaylist = (id) => getPlaylists().find((p) => p.id === id);
function savePlaylists(list) { localStorage.setItem(LIST_KEY, JSON.stringify(list)); }
function patchPlaylist(id, patch) {
  savePlaylists(getPlaylists().map((p) => (p.id === id ? { ...p, ...patch } : p)));
}

/** Adds a playlist from a link (url) or from a file's text. Throws with a readable message. */
export async function addPlaylist({ name, url, text, fileName, interval }) {
  const channels = text != null ? checkPlaylist(text) : await downloadPlaylist(url);
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await putChannels(id, channels);
  const p = {
    id,
    name: name || fileName || nameFromUrl(url) || 'Playlist',
    url: url || '',
    file: fileName || undefined,
    interval: url ? interval : 0, // a file can't be re-downloaded
    updatedAt: Date.now(),
    count: channels.length,
  };
  savePlaylists([...getPlaylists(), p]);
  return p;
}

export async function refreshPlaylist(id) {
  const p = getPlaylist(id);
  if (!p?.url) return;
  try {
    const channels = await downloadPlaylist(p.url);
    await putChannels(id, channels);
    patchPlaylist(id, { updatedAt: Date.now(), count: channels.length, error: undefined });
  } catch (e) {
    patchPlaylist(id, { error: e.message, updatedAt: Date.now() }); // don't retry on every load
    throw e;
  }
}

export async function removePlaylist(id) {
  savePlaylists(getPlaylists().filter((p) => p.id !== id));
  await deleteChannels(id);
}

/** Playlists whose auto-update interval has passed. Browsers can only update while the app is open. */
export function duePlaylists(now = Date.now()) {
  return getPlaylists().filter((p) => p.url && p.interval > 0 && now - p.updatedAt >= p.interval * 3600_000);
}

/** "https://iptv-org.github.io/iptv/countries/in.m3u" → "in (iptv-org.github.io)" */
function nameFromUrl(url) {
  try {
    const u = new URL(url);
    let file = decodeURIComponent(u.pathname.split('/').pop() || '').replace(/\.m3u8?$/i, '');
    if (!file || /^(get|playlist|index|list|php)$/i.test(file) || /\.php$/i.test(file)) file = '';
    return file ? `${file} (${u.hostname})` : u.hostname;
  } catch { return ''; }
}

// ---------- favourites ----------

export const getFavorites = () => read(FAV_KEY);
export const isFavorite = (url) => getFavorites().some((c) => c.url === url);
export function toggleFavorite(ch) {
  const list = getFavorites();
  const next = list.some((c) => c.url === ch.url)
    ? list.filter((c) => c.url !== ch.url)
    : [...list, { name: ch.name, url: ch.url, logo: ch.logo, group: ch.group, ...(ch.drm ? { drm: ch.drm } : {}) }];
  localStorage.setItem(FAV_KEY, JSON.stringify(next));
  return next.some((c) => c.url === ch.url);
}
