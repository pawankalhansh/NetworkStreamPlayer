// Attaches a stream to a <video> element using hls.js, dash.js or the browser itself,
// and exposes quality / audio / subtitle tracks the same way for all three.
//
// Track lists: { quality: Item[], audio: Item[], text: Item[] }, Item = { id, label, selected }.
// id -1 means "Auto" (quality) or "Off" (subtitles).

const CORS_HINT =
  'If the link works in the Android app or VLC, the server probably doesn\'t allow ' +
  'browser playback (CORS).';

const KEY_SYSTEMS = {
  widevine: 'com.widevine.alpha',
  playready: 'com.microsoft.playready',
  clearkey: 'org.w3.clearkey',
};
const DRM_NAMES = { widevine: 'Widevine', playready: 'PlayReady', clearkey: 'ClearKey' };

/**
 * @param {HTMLVideoElement} video
 * @param {{ url: string, type: string, drm?: { scheme: string, licenseUrl?: string, clearkeys?: object },
 *           onError: (msg: string) => void, onTracksChanged: () => void }} opts
 */
export async function createEngine(video, { url, type, drm, onError, onTracksChanged }) {
  if (drm?.scheme) await checkDrmSupport(drm.scheme);
  if (drm?.scheme && type !== 'hls' && type !== 'dash') {
    throw new Error('DRM works only with HLS (.m3u8) and DASH (.mpd) streams.');
  }
  switch (type) {
    case 'rtsp':
    case 'rtmp':
      throw new Error(
        `Browsers can't play ${type.toUpperCase()} streams. Use the Android app, ` +
        'or a server that re-publishes the stream as HLS or DASH.'
      );
    case 'ss':
      throw new Error("Smooth Streaming isn't supported in the browser. Try the HLS or DASH version of this stream.");
    case 'hls':
      return createHls(video, url, drm, onError, onTracksChanged);
    case 'dash':
      return createDash(video, url, drm, onError, onTracksChanged);
    default:
      return createNative(video, url, onError, onTracksChanged);
  }
}

async function checkDrmSupport(scheme) {
  const keySystem = KEY_SYSTEMS[scheme];
  if (!keySystem) throw new Error(`Unknown DRM scheme "${scheme}".`);
  if (!navigator.requestMediaKeySystemAccess) throw new Error('This browser has no DRM support (it needs an https:// page).');
  try {
    await navigator.requestMediaKeySystemAccess(keySystem, [{
      initDataTypes: ['cenc'],
      videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }],
    }]);
  } catch {
    throw new Error(`This browser doesn't support ${DRM_NAMES[scheme]} DRM.` +
      (scheme === 'playready' ? ' PlayReady works in Microsoft Edge.' : ''));
  }
}

async function createHls(video, url, drm, onError, onTracksChanged) {
  const { default: Hls } = await import('hls.js');
  if (!Hls.isSupported()) {
    // e.g. Safari: native HLS
    if (video.canPlayType('application/vnd.apple.mpegurl') && !drm) return createNative(video, url, onError, onTracksChanged);
    throw new Error("This browser can't play HLS streams.");
  }

  const config = { enableWorker: true };
  if (drm?.scheme) {
    if (!drm.licenseUrl) {
      throw new Error('For HLS streams, DRM needs a license server URL. ClearKey keys typed in work with DASH (.mpd) streams.');
    }
    config.emeEnabled = true;
    config.drmSystems = { [KEY_SYSTEMS[drm.scheme]]: { licenseUrl: drm.licenseUrl } };
  }
  const hls = new Hls(config);
  let mediaRecoveries = 0;
  hls.on(Hls.Events.ERROR, (_e, data) => {
    if (!data.fatal) return;
    if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries++ < 1) {
      hls.recoverMediaError();
      return;
    }
    if (data.type === Hls.ErrorTypes.KEY_SYSTEM_ERROR) {
      onError(`Can't play this stream: the DRM license was refused or couldn't be loaded (${data.details}). Check the DRM scheme and license URL.`);
      return;
    }
    const network = data.type === Hls.ErrorTypes.NETWORK_ERROR;
    const status = data.response?.code ? ` (HTTP ${data.response.code})` : '';
    const what = /manifest/i.test(data.details) ? "couldn't load the stream's playlist"
      : /level|frag|key/i.test(data.details) ? "couldn't load the video data"
      : network ? 'network error' : `playback error (${data.details})`;
    onError(`Can't play this stream: ${what}${status}.` +
      (network && !data.response?.code ? ` ${CORS_HINT}` : ''));
  });
  for (const ev of [
    Hls.Events.MANIFEST_PARSED, Hls.Events.LEVEL_SWITCHED,
    Hls.Events.AUDIO_TRACKS_UPDATED, Hls.Events.AUDIO_TRACK_SWITCHED,
    Hls.Events.SUBTITLE_TRACKS_UPDATED, Hls.Events.SUBTITLE_TRACK_SWITCH,
  ]) hls.on(ev, () => onTracksChanged());

  // Closed captions inside the video (CEA-608/708) become extra "captions" text tracks that
  // hls.js shows by default. List them in the menu and keep them hidden unless picked.
  let ccChoice = -1;
  const captionTracks = () => [...video.textTracks].filter((t) => t.kind === 'captions');
  const applyCaptions = () => captionTracks().forEach((t, i) => {
    const want = i === ccChoice ? 'showing' : 'hidden';
    if (t.mode !== want) t.mode = want;
  });
  const onAddTrack = () => { applyCaptions(); onTracksChanged(); };
  video.textTracks.addEventListener('addtrack', onAddTrack);
  video.textTracks.addEventListener('change', applyCaptions);

  hls.loadSource(url);
  hls.attachMedia(video);

  return {
    isLive: () => !!hls.latestLevelDetails?.live,
    getTracks() {
      const auto = hls.autoLevelEnabled;
      return {
        quality: [
          { id: -1, label: 'Auto', selected: auto },
          ...hls.levels.map((l, i) => ({ id: i, label: qualityLabel(l.height, l.bitrate), selected: !auto && hls.currentLevel === i })),
        ],
        audio: hls.audioTracks.map((t, i) => ({ id: i, label: t.name || t.lang || `Track ${i + 1}`, selected: hls.audioTrack === i })),
        text: [
          { id: -1, label: 'Off', selected: hls.subtitleTrack < 0 && ccChoice < 0 },
          ...hls.subtitleTracks.map((t, i) => ({ id: i, label: t.name || t.lang || `Track ${i + 1}`, selected: hls.subtitleTrack === i })),
          ...captionTracks().map((t, i) => ({ id: `cc${i}`, label: `${t.label || t.language || 'Captions'} (CC)`, selected: ccChoice === i })),
        ],
      };
    },
    selectTrack(kind, id) {
      if (kind === 'quality') hls.currentLevel = id; // -1 = auto
      else if (kind === 'audio') hls.audioTrack = id;
      else if (kind === 'text') {
        const cc = typeof id === 'string' ? Number(id.slice(2)) : -1;
        ccChoice = cc;
        hls.subtitleTrack = cc >= 0 ? -1 : id;
        hls.subtitleDisplay = cc < 0 && id >= 0;
        applyCaptions();
      }
      onTracksChanged();
    },
    destroy() {
      video.textTracks.removeEventListener('addtrack', onAddTrack);
      video.textTracks.removeEventListener('change', applyCaptions);
      hls.destroy();
    },
  };
}

async function createDash(video, url, drm, onError, onTracksChanged) {
  const dashjs = await import('dashjs');
  const player = dashjs.MediaPlayer().create();
  player.updateSettings({ debug: { logLevel: 2 } }); // errors only

  player.on('error', async (e) => {
    const err = e?.error ?? {};
    const msg = err.message || 'DASH playback error';
    // dash.js protection (DRM) errors are codes 100-199
    if ((err.code >= 100 && err.code < 200) || err.code === 24) {
      onError(`Can't play this stream: DRM error (${msg}). Check the DRM scheme, license URL or keys.`);
      return;
    }
    const network = /download|xhr|fetch|manifest|not available/i.test(msg) || (err.code >= 10 && err.code <= 30);
    if (!network) { onError(`Can't play this stream: ${msg}.`); return; }
    // dash.js doesn't say why a download failed. Ask once more: an HTTP status means the
    // server answered (e.g. 404); a thrown fetch means the browser blocked it (usually CORS).
    try {
      const res = await fetch(url, { cache: 'no-store' });
      onError(res.ok
        ? "Can't play this stream: couldn't load the video data."
        : `Can't play this stream: couldn't load the stream's manifest (HTTP ${res.status}).`);
    } catch {
      onError(`Can't play this stream: couldn't load the stream's manifest. ${CORS_HINT}`);
    }
  });
  for (const ev of ['streamInitialized', 'qualityChangeRendered', 'allTextTracksAdded', 'trackChangeRendered']) {
    player.on(ev, () => onTracksChanged());
  }
  if (drm?.scheme) {
    const keySystem = KEY_SYSTEMS[drm.scheme];
    const data = {};
    if (drm.licenseUrl) data.serverURL = drm.licenseUrl;
    if (drm.clearkeys) data.clearkeys = drm.clearkeys;
    if (!data.serverURL && !data.clearkeys) throw new Error('DRM needs a license server URL (or ClearKey keys).');
    player.setProtectionData({ [keySystem]: data });
  }
  player.initialize(video, url, true);

  const autoEnabled = () => player.getSettings().streaming?.abr?.autoSwitchBitrate?.video !== false;
  const sameTrack = (a, b) => !!a && !!b && (a === b || (a.id != null && a.id === b.id && a.lang === b.lang && a.index === b.index));
  const trackLabel = (t, i) => t.labels?.[0]?.text || t.lang || `Track ${i + 1}`;

  return {
    isLive: () => { try { return player.isDynamic(); } catch { return false; } },
    getTracks() {
      let reps = [], audio = [], text = [];
      try {
        reps = player.getRepresentationsByType('video') ?? [];
        audio = player.getTracksFor('audio') ?? [];
        text = player.getTracksFor('text') ?? [];
      } catch { /* stream not ready yet */ }
      const cur = safe(() => player.getCurrentRepresentationForType('video'));
      const curAudio = safe(() => player.getCurrentTrackFor('audio'));
      const curText = safe(() => player.getCurrentTrackFor('text'));
      const textOn = safe(() => player.isTextEnabled()) ?? false;
      const auto = autoEnabled();
      return {
        quality: [
          { id: -1, label: 'Auto', selected: auto },
          ...reps.map((r, i) => ({ id: i, label: qualityLabel(r.height, r.bandwidth), selected: !auto && cur?.id === r.id })),
        ],
        audio: audio.map((t, i) => ({ id: i, label: trackLabel(t, i), selected: sameTrack(curAudio, t) })),
        text: [
          { id: -1, label: 'Off', selected: !textOn || !curText },
          ...text.map((t, i) => ({ id: i, label: trackLabel(t, i), selected: textOn && sameTrack(curText, t) })),
        ],
      };
    },
    selectTrack(kind, id) {
      if (kind === 'quality') {
        player.updateSettings({ streaming: { abr: { autoSwitchBitrate: { video: id < 0 } } } });
        if (id >= 0) player.setRepresentationForTypeByIndex('video', id, true);
      } else if (kind === 'audio') {
        const t = player.getTracksFor('audio')[id];
        if (t) player.setCurrentTrack(t);
      } else if (kind === 'text') {
        if (id < 0) player.enableText(false);
        else {
          player.enableText(true);
          player.setTextTrack(id);
        }
      }
      onTracksChanged();
    },
    destroy() {
      if (typeof player.destroy === 'function') player.destroy();
      else player.reset();
    },
  };
}

function createNative(video, url, onError, onTracksChanged) {
  const onMediaError = () => {
    const code = video.error?.code;
    const isRemote = /^https?:/i.test(url);
    let msg;
    if (code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
      msg = "Can't play this file: the format or codec isn't supported by this browser" +
        (isRemote ? `, or the server refused the request. ${CORS_HINT}` : '.');
    } else if (code === MediaError.MEDIA_ERR_NETWORK) {
      msg = "Can't play this stream: network error.";
    } else if (code === MediaError.MEDIA_ERR_DECODE) {
      msg = "Can't play this file: it couldn't be decoded.";
    } else {
      msg = "Can't play this stream.";
    }
    onError(msg);
  };
  const tt = video.textTracks;
  video.addEventListener('error', onMediaError);
  tt.addEventListener('addtrack', onTracksChanged);
  tt.addEventListener('change', onTracksChanged);
  video.src = url;

  return {
    isLive: () => video.duration === Infinity,
    getTracks() {
      const list = [...tt];
      return {
        quality: [],
        audio: [],
        text: [
          { id: -1, label: 'Off', selected: !list.some((t) => t.mode === 'showing') },
          ...list.map((t, i) => ({ id: i, label: t.label || t.language || `Track ${i + 1}`, selected: t.mode === 'showing' })),
        ],
      };
    },
    selectTrack(kind, id) {
      if (kind !== 'text') return;
      [...tt].forEach((t, i) => { t.mode = i === id ? 'showing' : 'disabled'; });
      onTracksChanged();
    },
    destroy() {
      video.removeEventListener('error', onMediaError);
      tt.removeEventListener('addtrack', onTracksChanged);
      tt.removeEventListener('change', onTracksChanged);
    },
  };
}

function qualityLabel(height, bitrate) {
  const kbps = bitrate ? `${Math.round(bitrate / 1000)} kbps` : '';
  if (height) return kbps ? `${height}p · ${kbps}` : `${height}p`;
  return kbps || 'Unknown';
}

function safe(fn) {
  try { return fn(); } catch { return undefined; }
}
