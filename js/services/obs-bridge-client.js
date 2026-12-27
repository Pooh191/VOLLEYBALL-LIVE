/**
 * Local OBS Bridge Client (Communicates strictly with 127.0.0.1:4456)
 * Stores Bridge URL & Pairing Token in operator's browser localStorage ONLY (never Firestore).
 */

const STORAGE_KEY = 'vl_obs_bridge_config_v1';

export function loadBridgeConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { url: 'http://127.0.0.1:4456', token: '' };
    const parsed = JSON.parse(raw);
    return {
      url: String(parsed.url || 'http://127.0.0.1:4456').replace(/\/+$/, ''),
      token: String(parsed.token || '').trim(),
    };
  } catch {
    return { url: 'http://127.0.0.1:4456', token: '' };
  }
}

export function saveBridgeConfig({ url, token }) {
  const clean = {
    url: String(url || 'http://127.0.0.1:4456').trim().replace(/\/+$/, ''),
    token: String(token || '').trim(),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
  return clean;
}

/**
 * Reads auto-pair parameters from URL #hash (never sent to server/logs),
 * persists them in localStorage, and strips the hash immediately.
 */
export function captureAutoPairHash() {
  if (!window.location.hash || window.location.hash.length < 2) return null;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('bridgeToken');
  const url = params.get('bridgeUrl');
  if (!token) return null;
  const saved = saveBridgeConfig({ url: url || loadBridgeConfig().url, token });
  window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
  return saved;
}

async function request(path, { method = 'GET', body = null, requireAuth = true } = {}) {
  const cfg = loadBridgeConfig();
  const headers = { 'Content-Type': 'application/json' };
  if (requireAuth && cfg.token) {
    headers['X-Bridge-Token'] = cfg.token;
  }

  let res;
  try {
    res = await fetch(`${cfg.url}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('ติดต่อโปรแกรม OBS Local Bridge ไม่ได้ (เปิดไฟล์ bridge/start-bridge.bat ทิ้งไว้ก่อน)');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Bridge error (HTTP ${res.status})`);
  }
  return data;
}

export const obsBridge = {
  health: () => request('/api/health', { requireAuth: false }),
  status: (refresh = false) => request(`/api/status${refresh ? '?refresh=1' : ''}`),
  connectObs: (params) => request('/api/obs/connect', { method: 'POST', body: params }),
  disconnectObs: () => request('/api/obs/disconnect', { method: 'POST' }),
  startStream: () => request('/api/obs/stream/start', { method: 'POST' }),
  stopStream: () => request('/api/obs/stream/stop', { method: 'POST' }),
  startRecord: () => request('/api/obs/record/start', { method: 'POST' }),
  stopRecord: () => request('/api/obs/record/stop', { method: 'POST' }),
  switchScene: (sceneName) => request('/api/obs/scene/switch', { method: 'POST', body: { sceneName } }),
  createScene: (sceneName) => request('/api/obs/scene/create', { method: 'POST', body: { sceneName } }),
  renameScene: (sceneName, newSceneName) => request('/api/obs/scene/rename', { method: 'POST', body: { sceneName, newSceneName } }),
  removeScene: (sceneName) => request('/api/obs/scene/remove', { method: 'POST', body: { sceneName } }),
  seedScenes: (scenes) => request('/api/obs/scene/seed', { method: 'POST', body: { scenes } }),
  getSceneItems: (sceneName) => request(`/api/obs/scene-items?sceneName=${encodeURIComponent(sceneName || '')}`),
  getInputs: () => request('/api/obs/inputs'),
  createSource: (payload) => request('/api/obs/source/create', { method: 'POST', body: payload }),
  setupAll: (layouts) => request('/api/obs/setup-all', { method: 'POST', body: { layouts } }),
  toggleSceneItem: (sceneName, sceneItemId, enabled) =>
    request('/api/obs/scene-item/toggle', { method: 'POST', body: { sceneName, sceneItemId, enabled } }),
  removeSceneItem: (sceneName, sceneItemId) =>
    request('/api/obs/scene-item/remove', { method: 'POST', body: { sceneName, sceneItemId } }),
  refreshBrowserSource: (inputName = '') =>
    request('/api/obs/browser/refresh', { method: 'POST', body: { inputName } }),
};
