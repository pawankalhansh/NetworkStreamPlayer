// Same rules as the Android app's PlayerManager.detectType.

const PROGRESSIVE_EXTENSIONS = new Set([
  'mp4', 'm4v', 'mkv', 'webm', 'mov', 'avi', 'ts', 'flv', '3gp', 'ogv',
  'mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wav', 'flac',
]);

/**
 * @returns {'hls'|'dash'|'progressive'|'rtsp'|'rtmp'|'ss'}
 * Looks at the scheme and file extension first. For extensionless manifest URLs
 * (e.g. .../live/hls/channel1) it falls back to whole path segments or query
 * values named "hls"/"dash", not any "hls"/"dash" substring anywhere in the URL.
 */
export function detectType(url, fileName = '') {
  if (fileName) return extensionType(extOf(fileName)) ?? 'progressive';

  let u;
  try { u = new URL(url); } catch { return 'progressive'; }

  const scheme = u.protocol.slice(0, -1).toLowerCase();
  if (scheme === 'rtsp' || scheme === 'rtsps') return 'rtsp';
  if (scheme === 'rtmp' || scheme === 'rtmps') return 'rtmp';
  if (scheme === 'blob' || scheme === 'data') return 'progressive';

  const path = u.pathname.toLowerCase();
  const segments = path.split('/').filter(Boolean);
  const ext = extOf(segments.at(-1) ?? '');

  const byExt = extensionType(ext);
  if (byExt) return byExt;
  if (path.includes('.ism/manifest')) return 'ss';

  // extension hidden in the query string, e.g. ...?file=stream.m3u8
  const lower = url.toLowerCase();
  if (lower.includes('.m3u8')) return 'hls';
  if (lower.includes('.mpd')) return 'dash';
  if (lower.includes('.ism/manifest')) return 'ss';

  const tokens = [...segments, ...[...u.searchParams.values()].map((v) => v.toLowerCase())];
  if (tokens.some((t) => t === 'hls' || t === 'm3u8')) return 'hls';
  if (tokens.some((t) => t === 'dash' || t === 'mpd')) return 'dash';
  return 'progressive';
}

function extOf(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
}

function extensionType(ext) {
  if (ext === 'm3u8' || ext === 'm3u') return 'hls';
  if (ext === 'mpd') return 'dash';
  if (ext === 'ism') return 'ss';
  if (PROGRESSIVE_EXTENSIONS.has(ext)) return 'progressive';
  return null;
}

/**
 * For links with no known extension (common in IPTV playlists, e.g. .../play/1234),
 * peeks at the first bytes to tell an HLS playlist or DASH manifest from a plain video.
 * Falls back to detectType's answer if the server can't be read.
 */
export async function detectTypeAsync(url) {
  const type = detectType(url);
  if (type !== 'progressive') return type;
  let ext = '';
  try { ext = extOf(new URL(url).pathname.split('/').pop() ?? ''); } catch { return type; }
  if (!/^https?:/i.test(url) || extensionType(ext)) return type;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(url, { headers: { Range: 'bytes=0-2047' }, signal: ctrl.signal });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (/mpegurl/.test(ct)) { clearTimeout(timer); ctrl.abort(); return 'hls'; }
    if (/dash\+xml/.test(ct)) { clearTimeout(timer); ctrl.abort(); return 'dash'; }
    if (/^(video|audio)\//.test(ct)) { clearTimeout(timer); ctrl.abort(); return 'progressive'; }
    // Read only the first chunk: a live video stream that ignores Range never ends.
    const reader = res.body.getReader();
    const { value } = await reader.read();
    reader.cancel().catch(() => {});
    clearTimeout(timer);
    const head = new TextDecoder().decode(value?.slice(0, 2048)).trimStart();
    if (head.startsWith('#EXTM3U')) return 'hls';
    if (/<MPD[\s>]/.test(head)) return 'dash';
  } catch { /* blocked or offline: let the player try */ }
  return type;
}
