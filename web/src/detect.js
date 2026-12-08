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
