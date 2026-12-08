import { openPlayer, closePlayer } from './player.js';
import {
  getSettings, updateSettings, getHistory, addHistory, removeHistory, clearHistory,
} from './storage.js';

const $ = (id) => document.getElementById(id);
const views = { home: $('view-home'), settings: $('view-settings'), player: $('view-player') };

// A picked/dropped/launched file can't go in the URL, so it waits here for the #/play route.
let pendingFile = null;
// True once we've navigated inside the app, so "back" can use browser history.
let navigatedInApp = false;

// ---------- routing: #/  #/settings  #/play?u=<url>  #/play?file=1 ----------

function route() {
  const hash = location.hash || '#/';
  const [path, query = ''] = hash.slice(1).split('?');
  const params = new URLSearchParams(query);

  if (path === '/play') {
    const url = params.get('u');
    const file = params.has('file') ? pendingFile : null;
    if (!url && !file) { location.replace('#/'); return; } // e.g. reload after opening a file
    show('player');
    openPlayer({ url, file, onBack: goBack });
    return;
  }
  closePlayer();
  pendingFile = null;
  if (path === '/settings') { show('settings'); renderSettings(); }
  else { show('home'); renderHistory(); }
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

function playUrl(url, { save = true } = {}) {
  url = url.trim();
  if (!url) return;
  if (save) addHistory(url);
  navigate(`#/play?u=${encodeURIComponent(url)}`);
}

function playFile(file) {
  pendingFile = file;
  navigate(`#/play?file=1&t=${Date.now()}`); // unique, so a second file also triggers a route
}

window.addEventListener('hashchange', route);

// ---------- home ----------

$('url-form').addEventListener('submit', (e) => {
  e.preventDefault();
  playUrl($('url-input').value);
});

$('btn-open-file').addEventListener('click', () => $('file-input').click());
$('file-input').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (file) playFile(file);
});

function renderHistory() {
  const list = getHistory();
  const ul = $('recent-list');
  ul.replaceChildren();
  $('recent-empty').hidden = list.length > 0;
  for (const h of list) {
    const li = document.createElement('li');
    const open = document.createElement('button');
    open.className = 'open';
    open.title = h.url;
    const t = document.createElement('span');
    t.className = 't';
    t.textContent = h.title;
    const u = document.createElement('span');
    u.className = 'u';
    u.textContent = h.url;
    open.append(t, u);
    open.addEventListener('click', () => playUrl(h.url));

    const remove = document.createElement('button');
    remove.className = 'icon-btn remove';
    remove.title = 'Remove from history';
    remove.textContent = '✕';
    remove.addEventListener('click', () => { removeHistory(h.url); renderHistory(); });

    li.append(open, remove);
    ul.append(li);
  }
}

// Drop a video file or a link anywhere on the home screen
let dragDepth = 0;
document.addEventListener('dragenter', (e) => {
  if (views.home.hidden) return;
  e.preventDefault();
  dragDepth++;
  document.body.classList.add('drag-over');
});
document.addEventListener('dragleave', () => {
  if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('drag-over'); }
});
document.addEventListener('dragover', (e) => { if (!views.home.hidden) e.preventDefault(); });
document.addEventListener('drop', (e) => {
  dragDepth = 0;
  document.body.classList.remove('drag-over');
  if (views.home.hidden) return;
  e.preventDefault();
  const file = e.dataTransfer?.files?.[0];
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
route();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
