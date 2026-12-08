// Settings and Recent Streams, kept in localStorage (the Android app uses DataStore + Room).

const SETTINGS_KEY = 'nsp.settings';
const HISTORY_KEY = 'nsp.history';
const HISTORY_LIMIT = 50;

const DEFAULT_SETTINGS = { playbackSpeed: 1, subtitleFontSize: 16, backgroundPlayback: false };

function read(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...read(SETTINGS_KEY, {}) };
}

export function updateSettings(patch) {
  const next = { ...getSettings(), ...patch };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

/** @returns {{url: string, title: string, at: number, drm?: object}[]} newest first */
export function getHistory() {
  const list = read(HISTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function addHistory(url, title = url.slice(0, 50), drm = null) {
  const list = getHistory().filter((h) => h.url !== url);
  list.unshift({ url, title: title || url.slice(0, 50), at: Date.now(), ...(drm ? { drm } : {}) });
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_LIMIT)));
}

export function removeHistory(url) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(getHistory().filter((h) => h.url !== url)));
}

export function clearHistory() {
  localStorage.removeItem(HISTORY_KEY);
}
