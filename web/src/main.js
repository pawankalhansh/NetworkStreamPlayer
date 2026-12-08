import { openPlayer, closePlayer } from './player.js';
import {
  getSettings, updateSettings, getHistory, addHistory, removeHistory, clearHistory,
} from './storage.js';
import {
  UPDATE_INTERVALS, parseClearKeys, clearKeysToText,
  getPlaylists, getPlaylist, getChannels, addPlaylist, refreshPlaylist, removePlaylist, duePlaylists,
  getFavorites, isFavorite, toggleFavorite,
} from './playlists.js';

const $ = (id) => document.getElementById(id);
const views = {
  home: $('view-home'), channels: $('view-channels'), settings: $('view-settings'), player: $('view-player'),
};

// A picked/dropped/launched file can't go in the URL, so it waits here for the #/play route.
let pendingFile = null;
// True once we've navigated inside the app, so "back" can use browser history.
let navigatedInApp = false;

// ---------- routing: #/  #/settings  #/playlist?id=<id|fav>  #/play?u=<url>  #/play?file=1 ----------

function route() {
  const hash = location.hash || '#/';
  const [path, query = ''] = hash.slice(1).split('?');
  const params = new URLSearchParams(query);

  if (path === '/play') {
    const url = params.get('u');
    const file = params.has('file') ? pendingFile : null;
    if (!url && !file) { location.replace('#/'); return; } // e.g. reload after opening a file
    show('player');
    // Title and DRM settings were saved with the history entry when playback started.
    const saved = url ? getHistory().find((h) => h.url === url) : null;
    const title = saved && saved.title !== url.slice(0, 50) ? saved.title : undefined;
    openPlayer({ url, file, title, drm: saved?.drm, onBack: goBack });
    return;
  }
  closePlayer();
  pendingFile = null;
  if (path === '/settings') { show('settings'); renderSettings(); }
  else if (path === '/playlist') { show('channels'); openChannels(params.get('id')); }
  else { show('home'); renderHome(); }
}

function show(name) {
  for (const [k, el] of Object.entries(views)) el.hidden = k !== name;
}

function navigate(hash) {
  navigatedInApp = true;
  location.hash = hash;
}

function goBack() {
  if (navigatedInApp) history.back();
  else location.replace('#/');
}

/** @param {{ title?: string, drm?: object|null }} [opts] */
function playUrl(url, { title, drm } = {}) {
  url = url.trim();
  if (!url) return;
  addHistory(url, title, drm);
  navigate(`#/play?u=${encodeURIComponent(url)}`);
}

function playFile(file) {
  pendingFile = file;
  navigate(`#/play?file=1&t=${Date.now()}`); // unique, so a second file also triggers a route
}

window.addEventListener('hashchange', route);

// ---------- home: Play Stream ----------

const drmScheme = $('drm-scheme');
function syncDrmFields() {
  $('drm-fields').hidden = !drmScheme.value;
  $('drm-keys-box').hidden = drmScheme.value !== 'clearkey';
}
drmScheme.addEventListener('change', syncDrmFields);

/** DRM settings from the form, or null. Throws a readable message if they're incomplete. */
function readDrm() {
  const scheme = drmScheme.value;
  if (!scheme) return null;
  const licenseUrl = $('drm-license').value.trim();
  const keysText = scheme === 'clearkey' ? $('drm-keys').value.trim() : '';
  const clearkeys = keysText ? parseClearKeys(keysText) : null;
  if (keysText && !clearkeys) throw new Error('ClearKey keys should look like  kid:key  with 32 hex digits each.');
  if (!licenseUrl && !clearkeys) throw new Error('Enter the license server URL' + (scheme === 'clearkey' ? ' or the ClearKey keys.' : '.'));
  return { scheme, ...(licenseUrl ? { licenseUrl } : {}), ...(clearkeys ? { clearkeys } : {}) };
}

function fillDrm(drm) {
  drmScheme.value = drm?.scheme || '';
  $('drm-license').value = drm?.licenseUrl || '';
  $('drm-keys').value = clearKeysToText(drm?.clearkeys);
  $('drm-box').open = !!drm;
  syncDrmFields();
}

$('url-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const url = $('url-input').value.trim();
  // A channel list (.m3u), not a single stream: offer to add it as a playlist
  if (/\.m3u($|[?#])/i.test(url)) { openPlaylistDialog(url); return; }
  let drm;
  try { drm = readDrm(); } catch (err) { alertInline(err.message); return; }
  playUrl(url, { drm });
});

function alertInline(msg) {
  const input = drmScheme.value ? $('drm-license') : $('url-input');
  input.setCustomValidity(msg);
  input.reportValidity();
  input.addEventListener('input', () => input.setCustomValidity(''), { once: true });
}

// Paste buttons (the browser may ask for clipboard permission the first time)
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-paste]');
  if (!btn) return;
  const input = $(btn.dataset.paste);
  try {
    input.value = (await navigator.clipboard.readText()).trim();
    input.dispatchEvent(new Event('input'));
  } catch { /* permission denied: user can still press Ctrl+V */ }
  input.focus();
});

$('btn-open-file').addEventListener('click', () => $('file-input').click());
$('file-input').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (file) playFile(file);
});

function renderHome() {
  renderPlaylists();
  renderHistory();
}

function renderHistory() {
  const list = getHistory();
  const ul = $('recent-list');
  ul.replaceChildren();
  $('recent-empty').hidden = list.length > 0;
  for (const h of list) {
    ul.append(listRow({
      title: h.title + (h.drm ? '  🔒' : ''),
      sub: h.url,
      onOpen: () => playUrl(h.url, { title: h.title, drm: h.drm }),
      actions: [['✕', 'Remove from history', () => { removeHistory(h.url); renderHistory(); }]],
    }));
  }
}

/** A row like the Recent Streams items: clickable text plus small action buttons. */
function listRow({ title, sub, onOpen, actions = [], cls = '' }) {
  const li = document.createElement('li');
  if (cls) li.className = cls;
  const open = document.createElement('button');
  open.className = 'open';
  open.title = sub;
  const t = document.createElement('span');
  t.className = 't';
  t.textContent = title;
  const u = document.createElement('span');
  u.className = 'u';
  u.textContent = sub;
  open.append(t, u);
  open.addEventListener('click', onOpen);
  li.append(open);
  for (const [icon, label, fn] of actions) {
    const b = document.createElement('button');
    b.className = 'icon-btn action';
    b.title = label;
    b.setAttribute('aria-label', label);
    b.textContent = icon;
    b.addEventListener('click', fn);
    li.append(b);
  }
  return li;
}

// ---------- home: playlists ----------

const refreshing = new Set();

function renderPlaylists() {
  const list = getPlaylists();
  const favs = getFavorites();
  $('pl-total').textContent = list.length ? `Total: ${list.length}` : '';
  const ul = $('playlist-list');
  ul.replaceChildren();

  ul.append(listRow({
    title: '⭐ Favorites',
    sub: favs.length ? `Saved channels: ${favs.length}` : 'Saved channels: star a channel to keep it here',
    onOpen: () => navigate('#/playlist?id=fav'),
    cls: 'fav',
  }));

  for (const p of list) {
    const busy = refreshing.has(p.id);
    const info = busy ? 'Updating…'
      : p.error ? `⚠ ${p.error}`
      : `${p.count} channel${p.count === 1 ? '' : 's'} · ${p.url ? 'updated' : 'added'} ${timeAgo(p.updatedAt)}`;
    const source = p.url || `Local file: ${p.file}`;
    const actions = [];
    if (p.url) actions.push(['⟳', 'Update now', () => doRefresh(p.id)]);
    actions.push(['🗑', 'Delete playlist', async () => {
      if (!confirm(`Delete the playlist "${p.name}"?`)) return;
      await removePlaylist(p.id);
      renderPlaylists();
    }]);
    const row = listRow({
      title: p.name,
      sub: source,
      onOpen: () => navigate(`#/playlist?id=${encodeURIComponent(p.id)}`),
      actions,
    });
    const meta = document.createElement('span');
    meta.className = 'u' + (p.error && !busy ? ' err' : '');
    meta.textContent = info;
    row.querySelector('.open').append(meta);
    ul.append(row);
  }
}

async function doRefresh(id) {
  if (refreshing.has(id)) return;
  refreshing.add(id);
  renderIfHome();
  try { await refreshPlaylist(id); } catch { /* error is saved on the playlist and shown */ }
  refreshing.delete(id);
  renderIfHome();
  if (!views.channels.hidden && currentListId === id) openChannels(id);
}

function renderIfHome() { if (!views.home.hidden) renderPlaylists(); }

function timeAgo(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

// ---------- Add Playlist dialog ----------

const dlg = $('dlg-playlist');
let pickedFile = null;
for (const [hours, label] of UPDATE_INTERVALS) $('pl-interval').append(new Option(label, String(hours)));

function openPlaylistDialog(url = '') {
  $('pl-form').reset();
  $('pl-url').value = url;
  $('pl-error').hidden = true;
  $('pl-file-name').textContent = '';
  pickedFile = null;
  $('pl-add').disabled = false;
  $('pl-add').textContent = 'Add';
  dlg.showModal();
  (url ? $('pl-name') : $('pl-url')).focus();
}

$('btn-add-playlist').addEventListener('click', () => openPlaylistDialog());
$('pl-cancel').addEventListener('click', () => dlg.close());
$('pl-pick').addEventListener('click', () => $('pl-file').click());
$('pl-file').addEventListener('change', (e) => {
  pickedFile = e.target.files?.[0] ?? null;
  e.target.value = '';
  $('pl-file-name').textContent = pickedFile?.name ?? '';
  if (pickedFile) $('pl-url').value = '';
});
$('pl-url').addEventListener('input', () => {
  if ($('pl-url').value) { pickedFile = null; $('pl-file-name').textContent = ''; }
});

$('pl-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = $('pl-url').value.trim();
  const err = $('pl-error');
  err.hidden = true;
  if (!url && !pickedFile) { showDlgError('Enter a playlist URL or choose an .m3u file.'); return; }
  if (url && !/^https?:\/\//i.test(url)) { showDlgError('The playlist URL should start with http:// or https://'); return; }

  $('pl-add').disabled = true;
  $('pl-add').textContent = 'Loading…';
  try {
    await addPlaylist({
      name: $('pl-name').value.trim(),
      url: pickedFile ? '' : url,
      text: pickedFile ? await pickedFile.text() : undefined,
      fileName: pickedFile?.name.replace(/\.m3u8?$/i, ''),
      interval: Number($('pl-interval').value),
    });
    dlg.close();
    if (!views.home.hidden) renderPlaylists();
    else navigate('#/');
  } catch (ex) {
    showDlgError(ex.message);
  } finally {
    $('pl-add').disabled = false;
    $('pl-add').textContent = 'Add';
  }
});

function showDlgError(msg) {
  $('pl-error').textContent = msg;
  $('pl-error').hidden = false;
}

// ---------- channel list (a playlist or Favorites) ----------

const PAGE = 300;
let currentListId = null;
let allChannels = [];
let shown = PAGE;

async function openChannels(id) {
  currentListId = id;
  const isFav = id === 'fav';
  const p = isFav ? null : getPlaylist(id);
  if (!isFav && !p) { location.replace('#/'); return; }
  $('ch-title').textContent = isFav ? '⭐ Favorites' : p.name;
  $('ch-error').hidden = !p?.error;
  $('ch-error').textContent = p?.error ? `Last update failed: ${p.error}` : '';
  allChannels = isFav ? getFavorites() : await getChannels(id);
  if (currentListId !== id) return;

  const groups = [...new Set(allChannels.map((c) => c.group).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const sel = $('ch-group');
  const prev = sel.value;
  sel.replaceChildren(new Option(`All groups (${allChannels.length})`, ''));
  for (const g of groups) sel.append(new Option(g, g));
  sel.hidden = groups.length === 0;
  sel.value = groups.includes(prev) ? prev : '';
  shown = PAGE;
  renderChannels();
}

function filteredChannels() {
  const q = $('ch-search').value.trim().toLowerCase();
  const g = $('ch-group').value;
  return allChannels.filter((c) => (!g || c.group === g) && (!q || c.name.toLowerCase().includes(q)));
}

function renderChannels() {
  const list = filteredChannels();
  const ul = $('ch-list');
  ul.replaceChildren();
  $('ch-count').textContent = `${list.length} channel${list.length === 1 ? '' : 's'}`;
  $('ch-empty').hidden = list.length > 0;
  $('ch-empty').textContent = currentListId === 'fav' && !allChannels.length
    ? 'No favorites yet. Open a playlist and tap ☆ next to a channel.'
    : 'No channels match';

  for (const ch of list.slice(0, shown)) {
    const li = document.createElement('li');
    const open = document.createElement('button');
    open.className = 'open';
    open.title = ch.url;
    const logo = document.createElement('span');
    logo.className = 'logo';
    if (ch.logo) {
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      img.alt = '';
      img.src = ch.logo;
      img.onerror = () => { img.remove(); logo.textContent = initials(ch.name); };
      logo.append(img);
    } else logo.textContent = initials(ch.name);
    const text = document.createElement('span');
    text.className = 'text';
    const t = document.createElement('span');
    t.className = 't';
    t.textContent = ch.name + (ch.drm ? '  🔒' : '');
    const u = document.createElement('span');
    u.className = 'u';
    u.textContent = ch.group || ch.url;
    text.append(t, u);
    open.append(logo, text);
    open.addEventListener('click', () => playUrl(ch.url, { title: ch.name, drm: ch.drm }));

    const star = document.createElement('button');
    star.className = 'icon-btn action star';
    const setStar = (on) => {
      star.textContent = on ? '★' : '☆';
      star.classList.toggle('on', on);
      star.title = on ? 'Remove from Favorites' : 'Add to Favorites';
    };
    setStar(isFavorite(ch.url));
    star.addEventListener('click', () => {
      setStar(toggleFavorite(ch));
      if (currentListId === 'fav') { allChannels = getFavorites(); renderChannels(); }
    });
    li.append(open, star);
    ul.append(li);
  }
  $('ch-more').hidden = list.length <= shown;
  $('ch-more').textContent = `Show more (${list.length - shown} left)`;
}

function initials(name) {
  return (name.match(/\p{L}|\p{N}/gu) || ['?']).slice(0, 2).join('').toUpperCase();
}

$('ch-search').addEventListener('input', () => { shown = PAGE; renderChannels(); });
$('ch-group').addEventListener('change', () => { shown = PAGE; renderChannels(); });
$('ch-more').addEventListener('click', () => { shown += PAGE; renderChannels(); });

// Drop a video file or a link anywhere on the home screen
let dragDepth = 0;
document.addEventListener('dragenter', (e) => {
  if (views.home.hidden || dlg.open) return;
  e.preventDefault();
  dragDepth++;
  document.body.classList.add('drag-over');
});
document.addEventListener('dragleave', () => {
  if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('drag-over'); }
});
document.addEventListener('dragover', (e) => { if (!views.home.hidden && !dlg.open) e.preventDefault(); });
document.addEventListener('drop', (e) => {
  dragDepth = 0;
  document.body.classList.remove('drag-over');
  if (views.home.hidden || dlg.open) return;
  e.preventDefault();
  const file = e.dataTransfer?.files?.[0];
  if (file && /\.m3u8?$/i.test(file.name)) {
    // A dropped .m3u file is most likely a channel list
    openPlaylistDialog();
    pickedFile = file;
    $('pl-file-name').textContent = file.name;
    return;
  }
  if (file) { playFile(file); return; }
  const text = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || '';
  const link = text.split('\n').map((s) => s.trim()).find((s) => s && !s.startsWith('#'));
  if (link) playUrl(link);
});

// ---------- settings ----------

const speedIn = $('set-speed');
const subIn = $('set-subsize');
const bgIn = $('set-bg');

function renderSettings() {
  const s = getSettings();
  speedIn.value = String(s.playbackSpeed);
  subIn.value = String(s.subtitleFontSize);
  bgIn.checked = s.backgroundPlayback;
  $('set-speed-out').textContent = `${s.playbackSpeed.toFixed(2).replace(/0$/, '')}x`;
  $('set-subsize-out').textContent = `${s.subtitleFontSize}px`;
}
speedIn.addEventListener('input', () => { updateSettings({ playbackSpeed: Number(speedIn.value) }); renderSettings(); });
subIn.addEventListener('input', () => { updateSettings({ subtitleFontSize: Number(subIn.value) }); renderSettings(); });
bgIn.addEventListener('change', () => { updateSettings({ backgroundPlayback: bgIn.checked }); });
$('btn-clear-history').addEventListener('click', () => {
  if (confirm('Are you sure you want to clear all stream history?')) clearHistory();
});

// ---------- start ----------

// Installed app: "Open with → Network Stream Player" for video files (manifest file_handlers)
if ('launchQueue' in window) {
  window.launchQueue.setConsumer(async (params) => {
    const handle = params.files?.[0];
    if (handle) playFile(await handle.getFile());
  });
}

// Links like  https://<this app>/?url=https://example.com/stream.m3u8  play directly
const startUrl = new URLSearchParams(location.search).get('url');
if (startUrl) {
  history.replaceState(null, '', location.pathname + `#/play?u=${encodeURIComponent(startUrl)}`);
  addHistory(startUrl);
}
fillDrm(null);
route();

// Auto-update playlists whose interval has passed (now, and hourly while the app is open)
function autoUpdate() {
  for (const p of duePlaylists()) doRefresh(p.id);
}
autoUpdate();
setInterval(autoUpdate, 3600_000);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
