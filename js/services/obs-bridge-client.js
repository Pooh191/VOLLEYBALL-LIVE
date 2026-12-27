/**
 * Unified OBS Client (Direct Browser Mode by default — zero download!)
 * - 'direct' (default): Browser connects straight to ws://127.0.0.1:4455 (no Bridge/.bat needed)
 * - 'bridge' (fallback): Connects via local Node.js Bridge http://127.0.0.1:4456
 */

import { obsDirect } from './obs-direct-client.js';

const STORAGE_KEY = 'vl_obs_bridge_config_v1';
const MODE_KEY = 'vl_obs_connect_mode_v1';

export function getObsMode() {
  try {
    const m = localStorage.getItem(MODE_KEY);
    return m === 'bridge' ? 'bridge' : 'direct';
  } catch {
    return 'direct';
  }
}

export function setObsMode(mode) {
  const clean = mode === 'bridge' ? 'bridge' : 'direct';
  try {
    localStorage.setItem(MODE_KEY, clean);
  } catch {
    // ignore
  }
  return clean;
}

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

export function captureAutoPairHash() {
  if (!window.location.hash || window.location.hash.length < 2) return null;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('bridgeToken');
  const url = params.get('bridgeUrl');
  if (!token) return null;
  const saved = saveBridgeConfig({ url: url || loadBridgeConfig().url, token });
  setObsMode('bridge');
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
    throw new Error('ติดต่อโปรแกรม OBS Local Bridge ไม่ได้ (เปิดไฟล์ start-volleyball-live.bat หรือเปลี่ยนเป็นโหมดเชื่อมต่อตรง)');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Bridge error (HTTP ${res.status})`);
  }
  return data;
}

const rawBridge = {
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

function activeDriver() {
  return getObsMode() === 'bridge' ? rawBridge : obsDirect;
}

// Unified proxy exported as obsBridge so all pages (OBS, Scenes, Graphics, Control) support both modes automatically
export const obsBridge = {
  health: () => activeDriver().health(),
  status: (refresh = false) => activeDriver().status(refresh),
  connectObs: (params) => activeDriver().connectObs(params),
  disconnectObs: () => activeDriver().disconnectObs(),
  startStream: () => activeDriver().startStream(),
  stopStream: () => activeDriver().stopStream(),
  startRecord: () => activeDriver().startRecord(),
  stopRecord: () => activeDriver().stopRecord(),
  switchScene: (sceneName) => activeDriver().switchScene(sceneName),
  createScene: (sceneName) => activeDriver().createScene(sceneName),
  renameScene: (sceneName, newSceneName) => activeDriver().renameScene(sceneName, newSceneName),
  removeScene: (sceneName) => activeDriver().removeScene(sceneName),
  seedScenes: (scenes) => activeDriver().seedScenes(scenes),
  getSceneItems: (sceneName) => activeDriver().getSceneItems(sceneName),
  getInputs: () => activeDriver().getInputs(),
  createSource: (payload) => activeDriver().createSource(payload),
  setupAll: (layouts) => activeDriver().setupAll(layouts),
  toggleSceneItem: (sceneName, sceneItemId, enabled) => activeDriver().toggleSceneItem(sceneName, sceneItemId, enabled),
  removeSceneItem: (sceneName, sceneItemId) => activeDriver().removeSceneItem(sceneName, sceneItemId),
  refreshBrowserSource: (inputName = '') => activeDriver().refreshBrowserSource(inputName),
};
