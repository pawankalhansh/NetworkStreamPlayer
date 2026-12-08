// Player screen: controls, keyboard/mouse shortcuts, tracks menu, PiP, full screen,
// wake lock, media keys and background-playback rules.

import { createEngine } from './engine.js';
import { detectType, detectTypeAsync } from './detect.js';
import { getSettings } from './storage.js';

const $ = (id) => document.getElementById(id);
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4];
const HIDE_DELAY_MS = 3000;

const video = $('video');
const stage = $('stage');
const controls = $('controls');
const seek = $('seek');
const volume = $('volume');
const speed = $('speed');
const tracksMenu = $('tracks-menu');
const errorBox = $('player-error');
const spinner = $('spinner');

let engine = null;
let session = 0; // bumps on every open/close so late async results are ignored
let blobUrl = null;
let onBackCb = () => {};
let hideTimer = 0;
let seeking = false;
let pointerOnBar = false;
let wakeLock = null;
let active = false;

// ---------- open / close ----------

/**
 * @param {{ url?: string, file?: File, title?: string, drm?: object, onBack: () => void }} opts
 */
export async function openPlayer({ url, file, title, drm, onBack }) {
  closePlayer();
  active = true;
  onBackCb = onBack;
  const my = ++session;

  if (file) {
    blobUrl = URL.createObjectURL(file);
    url = blobUrl;
  }
  const name = title || file?.name || url;
  $('player-title').textContent = name;
  document.title = `${name} – Network Stream Player`;

  const settings = getSettings();
  document.documentElement.style.setProperty('--sub-size', `${settings.subtitleFontSize}px`);
  video.defaultPlaybackRate = settings.playbackSpeed;
  video.playbackRate = settings.playbackSpeed;
  syncSpeedSelect();
  volume.value = String(video.muted ? 0 : video.volume);

  showError(null);
  seek.value = '0';
  updateTime(); // don't leave the previous video's time on screen
  spinner.hidden = false;
  showControls();
  setupMediaSession(name);
  btnPip.hidden = !document.pictureInPictureEnabled;

  try {
    const type = file ? detectType(url, file.name) : await detectTypeAsync(url);
    if (my !== session) return;
    const e = await createEngine(video, {
      url,
      type,
      drm,
      onError: (msg) => {
        if (my !== session) return;
        // With wrong ClearKey keys the browser only reports a decode error
        if (drm && /DECODE/i.test(msg)) msg += ' The stream is encrypted: check that the DRM keys or license URL are right.';
        showError(msg);
      },
      onTracksChanged: () => { if (my === session && !tracksMenu.hidden) renderTracks(); },
    });
    if (my !== session) { e.destroy(); return; }
    engine = e;
    video.play().catch(() => { if (my === session) spinner.hidden = true; /* autoplay blocked: user presses play */ });
  } catch (err) {
    if (my === session) showError(err.message);
  }
}

export function closePlayer() {
  if (!active) return;
  active = false;
  session++;
  clearTimeout(hideTimer);
  tracksMenu.hidden = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (document.pictureInPictureElement === video) document.exitPictureInPicture().catch(() => {});
  engine?.destroy();
  engine = null;
  video.pause();
  video.removeAttribute('src');
  video.load();
  if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
  releaseWakeLock();
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  document.title = 'Network Stream Player';
}

function showError(msg) {
  errorBox.hidden = !msg;
  errorBox.textContent = msg ?? '';
  if (msg) { spinner.hidden = true; video.pause(); showControls(); }
}

// ---------- controls ----------

const btnPlay = $('btn-play');
const btnMute = $('btn-mute');
const btnPip = $('btn-pip');

for (const s of SPEEDS) {
  const o = document.createElement('option');
  o.value = String(s);
  o.textContent = `${s}x`;
  speed.append(o);
}
function syncSpeedSelect() {
  const r = video.playbackRate;
  if (!SPEEDS.includes(r)) {
    // a custom default speed from Settings that isn't in the list
    const o = document.createElement('option');
    o.value = String(r);
    o.textContent = `${r}x`;
    speed.append(o);
  }
  speed.value = String(r);
}

function togglePlay() {
  if (video.paused || video.ended) video.play().catch(() => {});
  else video.pause();
}

function seekBy(sec) {
  if (!isSeekable()) return;
  seekTo(video.currentTime + sec);
}

function isLive() {
  return video.duration === Infinity || !!engine?.isLive();
}

// Live streams aren't seekable here (same as the Android app's seekClamped).
function isSeekable() {
  return !isLive() && Number.isFinite(video.duration) && video.duration > 0;
}

/** Clamp like the Android app's seekClamped: never below 0 or past the end; skip live streams. */
function seekTo(t) {
  if (!isSeekable()) return;
  video.currentTime = Math.min(Math.max(0, t), video.duration);
  updateTime(); // show the new position now, not when the data arrives
}

function setVolume(v) {
  video.volume = Math.min(1, Math.max(0, v));
  video.muted = video.volume === 0;
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else stage.requestFullscreen().catch(() => {});
}

async function togglePip() {
  if (!document.pictureInPictureEnabled) return;
  try {
    if (document.pictureInPictureElement) await document.exitPictureInPicture();
    else await video.requestPictureInPicture();
  } catch { /* not ready yet */ }
}

btnPlay.addEventListener('click', togglePlay);
$('btn-rew').addEventListener('click', () => seekBy(-10));
$('btn-fwd').addEventListener('click', () => seekBy(10));
btnMute.addEventListener('click', () => {
  if (video.muted || video.volume === 0) { video.muted = false; if (video.volume === 0) video.volume = 0.5; }
  else video.muted = true;
});
volume.addEventListener('input', () => setVolume(Number(volume.value)));
speed.addEventListener('change', () => { video.playbackRate = Number(speed.value); });
$('btn-fs').addEventListener('click', toggleFullscreen);
btnPip.addEventListener('click', togglePip);
$('btn-back').addEventListener('click', () => onBackCb());
$('btn-tracks').addEventListener('click', (e) => {
  e.stopPropagation();
  tracksMenu.hidden = !tracksMenu.hidden;
  if (!tracksMenu.hidden) renderTracks();
  scheduleHide();
});

seek.addEventListener('input', () => {
  seeking = true;
  if (isSeekable()) $('time').textContent = `${fmt(Number(seek.value) / 1000 * video.duration)} / ${fmt(video.duration)}`;
});
seek.addEventListener('change', () => {
  if (isSeekable()) seekTo(Number(seek.value) / 1000 * video.duration);
  seeking = false;
  scheduleHide();
});

function updateTime() {
  const seekable = isSeekable();
  seek.disabled = !seekable;
  if (seeking) return;
  seek.value = seekable ? String(Math.round(video.currentTime / video.duration * 1000)) : '0';
  // Live streams count time from the stream's start (DASH: from 1970), so show just LIVE.
  if (isLive()) $('time').textContent = '● LIVE';
  else if (seekable) $('time').textContent = `${fmt(video.currentTime)} / ${fmt(video.duration)}`;
  else $('time').textContent = `${fmt(video.currentTime)} / --:--`; // nothing loaded yet, or it failed
}

function updatePlayState() {
  const playing = !video.paused && !video.ended;
  btnPlay.textContent = playing ? '⏸' : '▶';
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
  if (playing) { requestWakeLock(); scheduleHide(); }
  else { releaseWakeLock(); showControls(); }
}

video.addEventListener('timeupdate', updateTime);
video.addEventListener('durationchange', updateTime);
video.addEventListener('loadedmetadata', () => { updateTime(); if (!tracksMenu.hidden) renderTracks(); });
video.addEventListener('play', updatePlayState);
video.addEventListener('pause', updatePlayState);
video.addEventListener('ended', updatePlayState);
video.addEventListener('playing', () => { spinner.hidden = true; showError(null); });
video.addEventListener('waiting', () => { if (active && !video.paused && errorBox.hidden) spinner.hidden = false; });
video.addEventListener('pause', () => { spinner.hidden = true; });
video.addEventListener('canplay', () => { spinner.hidden = true; });
video.addEventListener('ratechange', syncSpeedSelect);
video.addEventListener('volumechange', () => {
  const muted = video.muted || video.volume === 0;
  btnMute.textContent = muted ? '🔇' : '🔊';
  volume.value = String(muted ? 0 : video.volume);
});

// ---------- tracks menu ----------

function renderTracks() {
  tracksMenu.replaceChildren();
  const tracks = engine?.getTracks() ?? { quality: [], audio: [], text: [] };
  const sections = [['quality', 'Quality'], ['audio', 'Audio'], ['text', 'Subtitles']];
  for (const [kind, heading] of sections) {
    const h = document.createElement('h3');
    h.textContent = heading;
    tracksMenu.append(h);
    const items = tracks[kind];
    // "Auto"/"Off" alone means there's nothing to pick
    if (!items.length || (items.length === 1 && items[0].id === -1)) {
      const p = document.createElement('div');
      p.className = 'none';
      p.textContent = kind === 'quality' ? 'Single quality' : 'None';
      tracksMenu.append(p);
      continue;
    }
    for (const item of items) {
      const b = document.createElement('button');
      b.textContent = item.label;
      if (item.selected) b.className = 'sel';
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        engine?.selectTrack(kind, item.id);
        renderTracks();
      });
      tracksMenu.append(b);
    }
  }
}

// ---------- auto-hide ----------
// Hide 3 s after the last mouse/keyboard activity, but never while paused, while the
// tracks menu is open, while the seek bar is being dragged or while the pointer is on a bar.

function showControls() {
  controls.classList.remove('hidden');
  stage.classList.remove('hide-cursor');
  scheduleHide();
}

function scheduleHide() {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (!active || video.paused || seeking || pointerOnBar || !tracksMenu.hidden || !errorBox.hidden) return;
    controls.classList.add('hidden');
    stage.classList.add('hide-cursor');
  }, HIDE_DELAY_MS);
}

stage.addEventListener('mousemove', showControls);
for (const bar of stage.querySelectorAll('.bar, .tracks-menu')) {
  bar.addEventListener('mouseenter', () => { pointerOnBar = true; });
  bar.addEventListener('mouseleave', () => { pointerOnBar = false; scheduleHide(); });
}

// Click the video: play/pause (or close the tracks menu). Double-click: full screen. Wheel: volume.
video.addEventListener('click', () => {
  if (!tracksMenu.hidden) { tracksMenu.hidden = true; scheduleHide(); return; }
  togglePlay();
});
video.addEventListener('dblclick', toggleFullscreen);
stage.addEventListener('wheel', (e) => {
  if (e.target.closest('.tracks-menu')) return;
  e.preventDefault();
  setVolume((video.muted ? 0 : video.volume) - Math.sign(e.deltaY) * 0.05);
  showControls();
}, { passive: false });

document.addEventListener('keydown', (e) => {
  if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target instanceof HTMLSelectElement) return;
  const k = e.key;
  let handled = true;
  if (k === ' ' || k === 'k' || k === 'K') togglePlay();
  else if (k === 'ArrowLeft' || k === 'j' || k === 'J') seekBy(-10);
  else if (k === 'ArrowRight' || k === 'l' || k === 'L') seekBy(10);
  else if (k === 'ArrowUp') setVolume((video.muted ? 0 : video.volume) + 0.05);
  else if (k === 'ArrowDown') setVolume((video.muted ? 0 : video.volume) - 0.05);
  else if (k === 'm' || k === 'M') btnMute.click();
  else if (k === 'f' || k === 'F') toggleFullscreen();
  else if (k === 'p' || k === 'P') togglePip();
  else if (k === 'Escape') {
    // In full screen the browser uses Esc to leave full screen; we never see it there.
    if (!tracksMenu.hidden) tracksMenu.hidden = true;
    else onBackCb();
  } else if (k >= '0' && k <= '9' && isSeekable()) seekTo(video.duration * Number(k) / 10);
  else handled = false;
  if (handled) { e.preventDefault(); showControls(); }
});

// ---------- background playback ----------
// Pause when the tab is hidden unless Background Playback is on. A PiP window keeps playing;
// closing the PiP window while the tab is hidden pauses (same rules as the Android app).

document.addEventListener('visibilitychange', () => {
  if (!active) return;
  if (document.hidden) {
    if (!getSettings().backgroundPlayback && document.pictureInPictureElement !== video) video.pause();
  } else if (!video.paused) {
    requestWakeLock(); // the browser drops the lock when the tab is hidden
  }
});
video.addEventListener('leavepictureinpicture', () => {
  if (active && document.hidden && !getSettings().backgroundPlayback) video.pause();
});

// ---------- keep the screen on only while playing ----------

async function requestWakeLock() {
  if (!('wakeLock' in navigator) || wakeLock || document.hidden) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => { wakeLock = null; });
    if (video.paused || !active) releaseWakeLock();
  } catch { /* denied, e.g. battery saver */ }
}

function releaseWakeLock() {
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}

// ---------- media keys / OS media controls ----------

function setupMediaSession(title) {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'Network Stream Player' });
  const handlers = {
    play: () => video.play().catch(() => {}),
    pause: () => video.pause(),
    stop: () => video.pause(),
    seekbackward: (d) => seekBy(-(d.seekOffset || 10)),
    seekforward: (d) => seekBy(d.seekOffset || 10),
    seekto: (d) => seekTo(d.seekTime),
  };
  for (const [action, fn] of Object.entries(handlers)) {
    try { navigator.mediaSession.setActionHandler(action, fn); } catch { /* unsupported action */ }
  }
}

function fmt(sec) {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const s = Math.floor(sec % 60), m = Math.floor(sec / 60) % 60, h = Math.floor(sec / 3600);
  const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
