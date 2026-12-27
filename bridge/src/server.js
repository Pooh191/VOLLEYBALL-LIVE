/**
 * VOLLEYBALL LIVE — Local OBS Bridge & Optional Local Web Server
 * -------------------------------------------------------------------------
 * - ควบคุม OBS Studio จากหน้าเว็บได้ครบ: สร้างฉาก, สร้าง Sources/Overlays (1920x1080),
 *   ตั้งค่าฉาก + Overlay อัตโนมัติครบชุดในคลิกเดียว, เปิด/ปิด Source, สลับฉาก, เริ่ม/หยุดไลฟ์
 * - รองรับเปิดจากโดเมนที่จดแล้ว (เช่น https://volleyball-live-d8ffd.web.app หรือโดเมนของคุณเอง)
 * - ปลอดภัย: OBS WebSocket เชื่อมเฉพาะในเครื่อง (127.0.0.1:4455) และต้องใช้ X-Bridge-Token ทุกคำสั่ง
 */

import { exec } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ObsWsClient } from './obs-ws-client.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(BRIDGE_DIR, '..');
const TOKEN_FILE = path.join(BRIDGE_DIR, '.bridge-token');
const CONFIG_FILE = path.join(BRIDGE_DIR, 'config.local.json');

const LISTEN_HOST = '127.0.0.1';
const LISTEN_PORT = Number(process.env.BRIDGE_PORT || 4456);
const WEB_PORT = Number(process.env.WEB_PORT || 8080);
const HOSTED_DEFAULT_URL = process.env.PUBLIC_BASE_URL || 'https://volleyball-live-d8ffd.web.app';
const SERVE_WEB = process.env.DISABLE_WEB_SERVER !== '1';
const AUTO_OPEN = process.env.NO_AUTO_OPEN !== '1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8',
};

function loadOrCreateToken() {
  if (process.env.BRIDGE_TOKEN) return process.env.BRIDGE_TOKEN.trim();
  if (fs.existsSync(TOKEN_FILE)) {
    const existing = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    if (existing.length >= 16) return existing;
  }
  const token = crypto.randomBytes(16).toString('hex');
  fs.writeFileSync(TOKEN_FILE, token, { encoding: 'utf8', mode: 0o600 });
  return token;
}

function loadLocalConfig() {
  if (!fs.existsSync(CONFIG_FILE)) return null;
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function saveLocalConfig(cfg) {
  const existing = loadLocalConfig() || {};
  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ ...existing, ...cfg }, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

const BRIDGE_TOKEN = loadOrCreateToken();
const obs = new ObsWsClient();

function log(msg) {
  console.log(`[${new Date().toLocaleTimeString('th-TH')}] ${msg}`);
}

obs.on('status', (s) => {
  if (s.connected) {
    log(`✅ เชื่อมต่อ OBS Studio สำเร็จ (${s.host}:${s.port}) • ฉากปัจจุบัน: ${s.currentScene || '-'}`);
  } else if (s.lastError) {
    log(`ℹ️ OBS: ${s.lastError}`);
  }
});

function isAllowedOrigin(reqOrigin) {
  if (!reqOrigin) return false;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin)) return true;
  if (/^https:\/\/[a-z0-9-]+\.(web\.app|firebaseapp\.com)$/i.test(reqOrigin)) return true;
  if (process.env.BRIDGE_ALLOW_ORIGIN && reqOrigin === process.env.BRIDGE_ALLOW_ORIGIN) return true;
  const saved = loadLocalConfig();
  if (Array.isArray(saved?.allowedOrigins) && saved.allowedOrigins.includes(reqOrigin)) return true;
  return false;
}

function setHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Bridge-Token');
  // Required by Chromium Private Network Access when an HTTPS domain calls 127.0.0.1
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
}

function sendJson(req, res, statusCode, body) {
  setHeaders(req, res);
  res.statusCode = statusCode;
  res.end(JSON.stringify(body));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 256 * 1024) {
        reject(new Error('Payload ใหญ่เกินไป'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch { reject(new Error('รูปแบบ JSON ไม่ถูกต้อง')); }
    });
    req.on('error', reject);
  });
}

function isAuthorized(req) {
  const token = String(req.headers['x-bridge-token'] || '');
  if (!token || token.length !== BRIDGE_TOKEN.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(BRIDGE_TOKEN));
}

function openBrowser(targetUrl) {
  if (process.platform === 'win32') {
    exec(`start "" "${targetUrl}"`);
  } else if (process.platform === 'darwin') {
    exec(`open "${targetUrl}"`);
  } else {
    exec(`xdg-open "${targetUrl}"`);
  }
}

function buildPairUrl(webBase = `http://127.0.0.1:${WEB_PORT}`) {
  return `${webBase.replace(/\/+$/, '')}/control/obs.html#bridgeUrl=http://${LISTEN_HOST}:${LISTEN_PORT}&bridgeToken=${encodeURIComponent(BRIDGE_TOKEN)}`;
}

// ---------- OBS Source & Scene Automation Helpers ----------
function validateOverlayUrl(rawUrl) {
  const str = String(rawUrl || '').trim();
  let parsed;
  try {
    parsed = new URL(str);
  } catch {
    throw new Error(`URL ไม่ถูกต้อง: ${str}`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`รองรับเฉพาะ http:// หรือ https:// เท่านั้น: ${str}`);
  }
  return parsed.toString();
}

function buildInputSettings(kind, opts = {}) {
  if (kind === 'browser_source') {
    return {
      url: validateOverlayUrl(opts.url),
      width: Number(opts.width) || 1920,
      height: Number(opts.height) || 1080,
      fps: Number(opts.fps) || 30,
      fps_custom: false,
      shutdown: Boolean(opts.shutdown),
      restart_when_active: Boolean(opts.restartWhenActive),
      css: String(opts.css || 'body { background-color: rgba(0, 0, 0, 0); margin: 0 auto; overflow: hidden; }'),
    };
  }
  if (kind === 'text_gdiplus_v3' || kind === 'text_gdiplus_v2' || kind === 'text_ft2_source_v2') {
    return {
      text: String(opts.text || 'VOLLEYBALL LIVE'),
    };
  }
  if (kind === 'color_source_v3' || kind === 'color_source_v2') {
    return {
      color: Number(opts.color) || 0xff16100b, // ABGR dark slate
      width: Number(opts.width) || 1920,
      height: Number(opts.height) || 1080,
    };
  }
  if (kind === 'image_source') {
    return {
      file: String(opts.file || ''),
    };
  }
  return opts.settings && typeof opts.settings === 'object' ? opts.settings : {};
}

async function resolveInputKind(requestedKind) {
  if (requestedKind !== 'text') return requestedKind;
  try {
    const res = await obs.call('GetInputKindList', { unversioned: false });
    const kinds = new Set(res.inputKinds || []);
    for (const candidate of ['text_gdiplus_v3', 'text_gdiplus_v2', 'text_ft2_source_v2']) {
      if (kinds.has(candidate)) return candidate;
    }
  } catch {
    // ignore and fallback
  }
  return 'text_gdiplus_v3';
}

async function ensureScene(sceneName, existingSet) {
  if (existingSet.has(sceneName)) return false;
  await obs.call('CreateScene', { sceneName });
  existingSet.add(sceneName);
  return true;
}

async function ensureSourceInScene({ sceneName, inputName, inputKind, settings, enabled = true, existingInputs, sceneItemsMap }) {
  const result = { createdSource: false, updatedSource: false, attachedItem: false };
  const resolvedKind = await resolveInputKind(inputKind);

  if (!existingInputs.has(inputName)) {
    await obs.call('CreateInput', {
      sceneName,
      inputName,
      inputKind: resolvedKind,
      inputSettings: settings,
      sceneItemEnabled: enabled,
    });
    existingInputs.set(inputName, { inputName, inputKind: resolvedKind });
    result.createdSource = true;
    result.attachedItem = true;
    // Track newly added item in scene
    if (!sceneItemsMap.has(sceneName)) sceneItemsMap.set(sceneName, new Set());
    sceneItemsMap.get(sceneName).add(inputName);
    return result;
  }

  // Source already exists — update its settings (e.g., new domain URL / matchId)
  if (settings && Object.keys(settings).length > 0) {
    await obs.call('SetInputSettings', {
      inputName,
      inputSettings: settings,
      overlay: true,
    });
    result.updatedSource = true;
  }

  // Attach to target scene if not already present inside it
  if (!sceneItemsMap.has(sceneName)) {
    const list = await obs.call('GetSceneItemList', { sceneName }).catch(() => ({ sceneItems: [] }));
    sceneItemsMap.set(sceneName, new Set((list.sceneItems || []).map((i) => i.sourceName)));
  }

  if (!sceneItemsMap.get(sceneName).has(inputName)) {
    await obs.call('CreateSceneItem', {
      sceneName,
      sourceName: inputName,
      sceneItemEnabled: enabled,
    });
    sceneItemsMap.get(sceneName).add(inputName);
    result.attachedItem = true;
  }

  return result;
}

// ---------- Local Static Web Server (optional fallback for local preview) ----------
function startWebServer() {
  return new Promise((resolve) => {
    const webServer = http.createServer((req, res) => {
      const url = new URL(req.url || '/', `http://${LISTEN_HOST}:${WEB_PORT}`);
      let reqPath;
      try {
        reqPath = decodeURIComponent(url.pathname);
      } catch {
        res.statusCode = 400;
        return res.end('Bad Request');
      }

      if (reqPath === '/') reqPath = '/index.html';
      const resolved = path.resolve(ROOT_DIR, `.${reqPath}`);

      const rel = path.relative(ROOT_DIR, resolved).replace(/\\/g, '/');
      const blocked =
        rel.startsWith('..') ||
        rel.startsWith('.git/') ||
        rel.startsWith('node_modules/') ||
        rel === 'bridge/.bridge-token' ||
        rel === 'bridge/config.local.json' ||
        rel.endsWith('.env');

      if (blocked || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.end('404 Not Found');
      }

      const ext = path.extname(resolved).toLowerCase();
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-cache');
      fs.createReadStream(resolved).pipe(res);
    });

    webServer.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        log(`ℹ️ เว็บเซิร์ฟเวอร์พอร์ต ${WEB_PORT} เปิดอยู่แล้ว — ใช้ตัวเดิมต่อได้เลย`);
      } else {
        log(`ℹ️ เปิดเว็บเซิร์ฟเวอร์อัตโนมัติไม่สำเร็จ: ${err.message}`);
      }
      resolve(false);
    });

    webServer.listen(WEB_PORT, LISTEN_HOST, () => {
      log(`🌐 เปิดหน้าเว็บภายในเครื่องที่ http://localhost:${WEB_PORT}`);
      resolve(true);
    });
  });
}

// ---------- OBS Bridge API Server ----------
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    setHeaders(req, res);
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${LISTEN_HOST}:${LISTEN_PORT}`);
  const route = url.pathname;

  // Shortcut redirect: http://127.0.0.1:4456/open -> auto-paired OBS control page
  if (req.method === 'GET' && (route === '/' || route === '/open')) {
    const requestedWeb = url.searchParams.get('web') || '';
    const useHosted = url.searchParams.get('hosted') === '1';
    let safeWeb = `http://localhost:${WEB_PORT}`;
    if (useHosted) {
      safeWeb = HOSTED_DEFAULT_URL;
    } else if (requestedWeb && isAllowedOrigin(requestedWeb)) {
      safeWeb = requestedWeb;
    }
    res.statusCode = 302;
    res.setHeader('Location', buildPairUrl(safeWeb));
    res.end();
    return;
  }

  // Health check (no secrets returned)
  if (req.method === 'GET' && route === '/api/health') {
    return sendJson(req, res, 200, {
      ok: true,
      bridge: 'volleyball-live-obs-bridge',
      version: '1.2.0',
      obsConnected: obs.connected,
      hostedUrl: HOSTED_DEFAULT_URL,
      webUrl: `http://localhost:${WEB_PORT}`,
    });
  }

  if (!isAuthorized(req)) {
    return sendJson(req, res, 401, {
      ok: false,
      error: 'ยังไม่ได้จับคู่กับ Bridge — เปิดลิงก์ http://127.0.0.1:4456/open หรือวาง Bridge Token ในตั้งค่าขั้นสูง',
    });
  }

  try {
    if (req.method === 'GET' && route === '/api/status') {
      const refresh = url.searchParams.get('refresh') === '1';
      const status = refresh && obs.connected ? await obs.refreshSnapshot() : obs.getStatus();
      return sendJson(req, res, 200, { ok: true, bridgeVersion: '1.2.0', obs: status });
    }

    if (req.method === 'GET' && route === '/api/obs/inputs') {
      const data = await obs.call('GetInputList');
      return sendJson(req, res, 200, { ok: true, inputs: data.inputs || [] });
    }

    if (req.method === 'POST' && route === '/api/obs/connect') {
      const body = await readJson(req);
      const saved = loadLocalConfig();
      const host = String(body.host || saved?.host || '127.0.0.1').trim();
      const port = Number(body.port || saved?.port) || 4455;
      const password = body.password !== undefined && body.password !== ''
        ? String(body.password)
        : String(saved?.password || '');

      if (body.remember !== false) {
        saveLocalConfig({ host, port, password });
      }
      const status = await obs.connect({ host, port, password });
      return sendJson(req, res, 200, { ok: true, obs: status });
    }

    if (req.method === 'POST' && route === '/api/obs/disconnect') {
      obs.disconnect();
      return sendJson(req, res, 200, { ok: true, obs: obs.getStatus() });
    }

    if (req.method === 'POST' && route === '/api/obs/stream/start') {
      await obs.call('StartStream');
      log('Command: StartStream');
      return sendJson(req, res, 200, { ok: true, obs: await obs.refreshSnapshot() });
    }

    if (req.method === 'POST' && route === '/api/obs/stream/stop') {
      await obs.call('StopStream');
      log('Command: StopStream');
      return sendJson(req, res, 200, { ok: true, obs: await obs.refreshSnapshot() });
    }

    if (req.method === 'POST' && route === '/api/obs/record/start') {
      await obs.call('StartRecord');
      log('Command: StartRecord');
      return sendJson(req, res, 200, { ok: true, obs: await obs.refreshSnapshot() });
    }

    if (req.method === 'POST' && route === '/api/obs/record/stop') {
      await obs.call('StopRecord');
      log('Command: StopRecord');
      return sendJson(req, res, 200, { ok: true, obs: await obs.refreshSnapshot() });
    }

    if (req.method === 'POST' && route === '/api/obs/scene/switch') {
      const body = await readJson(req);
      if (!body.sceneName) return sendJson(req, res, 400, { ok: false, error: 'กรุณาระบุชื่อ Scene' });
      await obs.call('SetCurrentProgramScene', { sceneName: String(body.sceneName) });
      log(`Scene switched -> ${body.sceneName}`);
      return sendJson(req, res, 200, { ok: true, obs: await obs.refreshSnapshot() });
    }

    if (req.method === 'POST' && route === '/api/obs/scene/create') {
      const body = await readJson(req);
      if (!body.sceneName) return sendJson(req, res, 400, { ok: false, error: 'กรุณาระบุชื่อ Scene' });
      await obs.call('CreateScene', { sceneName: String(body.sceneName) });
      log(`Scene created -> ${body.sceneName}`);
      return sendJson(req, res, 200, { ok: true, obs: await obs.refreshSnapshot() });
    }

    if (req.method === 'POST' && route === '/api/obs/scene/rename') {
      const body = await readJson(req);
      if (!body.sceneName || !body.newSceneName) {
        return sendJson(req, res, 400, { ok: false, error: 'กรุณาระบุชื่อ Scene เดิมและชื่อใหม่' });
      }
      await obs.call('SetSceneName', {
        sceneName: String(body.sceneName),
        newSceneName: String(body.newSceneName),
      });
      return sendJson(req, res, 200, { ok: true, obs: await obs.refreshSnapshot() });
    }

    if (req.method === 'POST' && route === '/api/obs/scene/remove') {
      const body = await readJson(req);
      if (!body.sceneName) return sendJson(req, res, 400, { ok: false, error: 'กรุณาระบุชื่อ Scene' });
      await obs.call('RemoveScene', { sceneName: String(body.sceneName) });
      return sendJson(req, res, 200, { ok: true, obs: await obs.refreshSnapshot() });
    }

    if (req.method === 'POST' && route === '/api/obs/scene/seed') {
      const body = await readJson(req);
      const names = Array.isArray(body.scenes) ? body.scenes : [];
      const current = await obs.call('GetSceneList');
      const existing = new Set((current.scenes || []).map((s) => s.sceneName));
      const created = [];
      for (const name of names) {
        if (!name || existing.has(name)) continue;
        await obs.call('CreateScene', { sceneName: String(name) });
        created.push(name);
      }
      return sendJson(req, res, 200, { ok: true, created, obs: await obs.refreshSnapshot() });
    }

    // Create a Source (Browser Source / Text / Color / Image) directly inside a Scene
    if (req.method === 'POST' && route === '/api/obs/source/create') {
      const body = await readJson(req);
      const sceneName = String(body.sceneName || obs.state.currentScene || '').trim();
      const inputName = String(body.inputName || '').trim();
      const inputKind = String(body.inputKind || 'browser_source').trim();
      if (!sceneName) return sendJson(req, res, 400, { ok: false, error: 'กรุณาเลือกฉากที่ต้องการเพิ่ม Source' });
      if (!inputName) return sendJson(req, res, 400, { ok: false, error: 'กรุณาตั้งชื่อ Source' });

      const [sceneList, inputList] = await Promise.all([
        obs.call('GetSceneList'),
        obs.call('GetInputList'),
      ]);
      const existingScenes = new Set((sceneList.scenes || []).map((s) => s.sceneName));
      const existingInputs = new Map((inputList.inputs || []).map((i) => [i.inputName, i]));
      const sceneItemsMap = new Map();

      await ensureScene(sceneName, existingScenes);
      const settings = buildInputSettings(inputKind, body);
      const outcome = await ensureSourceInScene({
        sceneName,
        inputName,
        inputKind,
        settings,
        enabled: body.enabled !== false,
        existingInputs,
        sceneItemsMap,
      });

      log(`Source ${outcome.createdSource ? 'created' : 'updated'} -> "${inputName}" in "${sceneName}"`);
      return sendJson(req, res, 200, { ok: true, outcome, obs: await obs.refreshSnapshot() });
    }

    // 1-Click Auto-Setup: Create all standard scenes + attach 1920x1080 Browser Source overlays
    if (req.method === 'POST' && route === '/api/obs/setup-all') {
      const body = await readJson(req);
      const layouts = Array.isArray(body.layouts) ? body.layouts : [];
      if (!layouts.length) {
        return sendJson(req, res, 400, { ok: false, error: 'ไม่มีรายการฉากและ Overlay สำหรับตั้งค่า' });
      }

      const [sceneList, inputList] = await Promise.all([
        obs.call('GetSceneList'),
        obs.call('GetInputList'),
      ]);
      const existingScenes = new Set((sceneList.scenes || []).map((s) => s.sceneName));
      const existingInputs = new Map((inputList.inputs || []).map((i) => [i.inputName, i]));
      const sceneItemsMap = new Map();

      const summary = {
        createdScenes: [],
        createdSources: [],
        updatedSources: [],
        attachedItems: [],
      };

      for (const layout of layouts) {
        const sceneName = String(layout?.sceneName || '').trim();
        if (!sceneName) continue;
        const created = await ensureScene(sceneName, existingScenes);
        if (created) summary.createdScenes.push(sceneName);

        const sources = Array.isArray(layout.sources) ? layout.sources : [];
        for (const src of sources) {
          const inputName = String(src?.name || '').trim();
          const inputKind = String(src?.kind || 'browser_source').trim();
          if (!inputName) continue;
          const settings = buildInputSettings(inputKind, src);
          const out = await ensureSourceInScene({
            sceneName,
            inputName,
            inputKind,
            settings,
            enabled: src.enabled !== false,
            existingInputs,
            sceneItemsMap,
          });
          if (out.createdSource) summary.createdSources.push(inputName);
          if (out.updatedSource && !summary.updatedSources.includes(inputName)) {
            summary.updatedSources.push(inputName);
          }
          if (out.attachedItem) summary.attachedItems.push(`${sceneName} → ${inputName}`);
        }
      }

      // Optional: remember custom origin if caller is a custom registered HTTPS domain
      const callerOrigin = req.headers.origin;
      if (callerOrigin && /^https:\/\//i.test(callerOrigin) && !isAllowedOrigin(callerOrigin)) {
        // unreachable due to CORS, handled by env/config
      }

      log(
        `Auto-Setup complete: +${summary.createdScenes.length} scenes, +${summary.createdSources.length} sources, ${summary.updatedSources.length} updated`
      );
      return sendJson(req, res, 200, { ok: true, summary, obs: await obs.refreshSnapshot() });
    }

    if (req.method === 'GET' && route === '/api/obs/scene-items') {
      const sceneName = url.searchParams.get('sceneName') || obs.state.currentScene;
      if (!sceneName) return sendJson(req, res, 400, { ok: false, error: 'ไม่พบ Scene ปัจจุบัน' });
      const data = await obs.call('GetSceneItemList', { sceneName });
      return sendJson(req, res, 200, { ok: true, sceneName, items: data.sceneItems || [] });
    }

    if (req.method === 'POST' && route === '/api/obs/scene-item/toggle') {
      const body = await readJson(req);
      await obs.call('SetSceneItemEnabled', {
        sceneName: String(body.sceneName),
        sceneItemId: Number(body.sceneItemId),
        sceneItemEnabled: Boolean(body.enabled),
      });
      return sendJson(req, res, 200, { ok: true });
    }

    if (req.method === 'POST' && route === '/api/obs/scene-item/remove') {
      const body = await readJson(req);
      await obs.call('RemoveSceneItem', {
        sceneName: String(body.sceneName),
        sceneItemId: Number(body.sceneItemId),
      });
      return sendJson(req, res, 200, { ok: true });
    }

    if (req.method === 'POST' && route === '/api/obs/browser/refresh') {
      const body = await readJson(req);
      const inputsData = await obs.call('GetInputList', { inputKind: 'browser_source' });
      const inputs = inputsData.inputs || [];
      const target = body.inputName ? inputs.filter((i) => i.inputName === body.inputName) : inputs;
      const refreshed = [];
      for (const inp of target) {
        await obs.call('PressInputPropertiesButton', {
          inputName: inp.inputName,
          propertyName: 'refreshnocache',
        });
        refreshed.push(inp.inputName);
      }
      return sendJson(req, res, 200, { ok: true, refreshed });
    }

    return sendJson(req, res, 404, { ok: false, error: 'ไม่พบ endpoint นี้' });
  } catch (err) {
    return sendJson(req, res, 400, { ok: false, error: err?.message || String(err) });
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log('');
    console.log('ℹ️ OBS Bridge กำลังทำงานอยู่แล้วในเครื่องนี้!');
    const pairUrl = buildPairUrl();
    console.log(`เปิดหน้าควบคุม OBS (ในเครื่อง): ${pairUrl}`);
    console.log(`เปิดหน้าควบคุม OBS (ออนไลน์):  ${buildPairUrl(HOSTED_DEFAULT_URL)}`);
    if (AUTO_OPEN) openBrowser(pairUrl);
    process.exit(0);
  }
  console.error('Bridge error:', err);
  process.exit(1);
});

server.listen(LISTEN_PORT, LISTEN_HOST, async () => {
  if (SERVE_WEB) await startWebServer();

  const pairLocalUrl = buildPairUrl();
  const pairHostedUrl = buildPairUrl(HOSTED_DEFAULT_URL);
  console.log('==============================================================');
  console.log('  VOLLEYBALL LIVE — Local OBS Bridge (v1.2)');
  console.log(`  โดเมนหลัก (Overlay) : ${HOSTED_DEFAULT_URL}`);
  console.log(`  จับคู่ผ่านเว็บออนไลน์  : ${pairHostedUrl}`);
  console.log(`  จับคู่ในเครื่อง       : http://${LISTEN_HOST}:${LISTEN_PORT}/open`);
  console.log(`  Bridge Token        : ${BRIDGE_TOKEN}`);
  console.log('  ความปลอดภัย         : OBS WebSocket ใช้เฉพาะในเครื่อง 127.0.0.1');
  console.log('==============================================================');
  console.log('อย่าปิดหน้าต่างนี้ขณะใช้งาน OBS (ย่อลง Taskbar ได้)');
  console.log('');

  const saved = loadLocalConfig();
  const initialCfg = saved?.host
    ? saved
    : { host: '127.0.0.1', port: 4455, password: '' };
  log(`กำลังลองเชื่อมต่อ OBS อัตโนมัติ (${initialCfg.host}:${initialCfg.port})...`);
  obs.connect(initialCfg).catch(() => {});

  if (AUTO_OPEN) {
    setTimeout(() => openBrowser(pairLocalUrl), 400);
  }
});
