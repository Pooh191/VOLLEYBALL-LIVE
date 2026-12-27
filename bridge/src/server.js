/**
 * VOLLEYBALL LIVE — Local OBS Bridge Server
 * -------------------------------------------------------------------------
 * Security design:
 * - Binds strictly to 127.0.0.1:4456 (never exposed to public internet)
 * - Requires X-Bridge-Token on all state-changing & private endpoints
 * - Token is stored locally in bridge/.bridge-token (gitignored) and printed at launch
 * - OBS WebSocket password stays strictly on this machine
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ObsWsClient } from './obs-ws-client.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BRIDGE_DIR = path.resolve(__dirname, '..');
const TOKEN_FILE = path.join(BRIDGE_DIR, '.bridge-token');
const CONFIG_FILE = path.join(BRIDGE_DIR, 'config.local.json');

const LISTEN_HOST = '127.0.0.1';
const LISTEN_PORT = Number(process.env.BRIDGE_PORT || 4456);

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
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), { encoding: 'utf8', mode: 0o600 });
}

const BRIDGE_TOKEN = loadOrCreateToken();
const obs = new ObsWsClient();

function log(msg) {
  console.log(`[${new Date().toLocaleTimeString('th-TH')}] ${msg}`);
}

obs.on('status', (s) => {
  if (s.connected) {
    log(`OBS connected (${s.host}:${s.port}) • Scene: ${s.currentScene || '-'}`);
  } else if (s.lastError) {
    log(`OBS notice: ${s.lastError}`);
  }
});

// Allowed local origins + optional custom origin via BRIDGE_ALLOW_ORIGIN
function getCorsOrigin(reqOrigin) {
  if (!reqOrigin) return '';
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqOrigin)) return reqOrigin;
  if (/^https:\/\/[a-z0-9-]+\.(web\.app|firebaseapp\.com)$/i.test(reqOrigin)) return reqOrigin;
  if (process.env.BRIDGE_ALLOW_ORIGIN && reqOrigin === process.env.BRIDGE_ALLOW_ORIGIN) return reqOrigin;
  return '';
}

function setHeaders(req, res) {
  const origin = getCorsOrigin(req.headers.origin);
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Bridge-Token');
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
      if (raw.length > 64 * 1024) {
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

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    setHeaders(req, res);
    res.statusCode = 204;
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${LISTEN_HOST}:${LISTEN_PORT}`);
  const route = url.pathname;

  // Health check (does NOT reveal passwords, scenes, or tokens)
  if (req.method === 'GET' && route === '/api/health') {
    return sendJson(req, res, 200, {
      ok: true,
      bridge: 'volleyball-live-obs-bridge',
      version: '1.0.0',
      obsConnected: obs.connected,
    });
  }

  if (!isAuthorized(req)) {
    return sendJson(req, res, 401, {
      ok: false,
      error: 'Bridge Token ไม่ถูกต้อง — คัดลอก Token จากหน้าต่างโปรแกรม Bridge มาวางในหน้าควบคุม OBS',
    });
  }

  try {
    if (req.method === 'GET' && route === '/api/status') {
      const refresh = url.searchParams.get('refresh') === '1';
      const status = refresh && obs.connected ? await obs.refreshSnapshot() : obs.getStatus();
      return sendJson(req, res, 200, { ok: true, bridgeVersion: '1.0.0', obs: status });
    }

    if (req.method === 'POST' && route === '/api/obs/connect') {
      const body = await readJson(req);
      const host = String(body.host || '127.0.0.1').trim();
      const port = Number(body.port) || 4455;
      const password = String(body.password ?? '');
      if (body.remember) {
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

server.listen(LISTEN_PORT, LISTEN_HOST, () => {
  console.log('==============================================================');
  console.log('  VOLLEYBALL LIVE — Local OBS Bridge');
  console.log(`  Bridge URL   : http://${LISTEN_HOST}:${LISTEN_PORT}`);
  console.log(`  Bridge Token : ${BRIDGE_TOKEN}`);
  console.log('  Security     : Localhost ONLY (ห้ามเปิดพอร์ตนี้ออกอินเทอร์เน็ต)');
  console.log('==============================================================');
  console.log('นำ Bridge URL และ Token ไปกรอกในหน้าเว็บเมนู "สถานะ OBS"');
  console.log('');

  const saved = loadLocalConfig();
  if (saved?.host) {
    log(`กำลังลองเชื่อมต่อ OBS อัตโนมัติ (${saved.host}:${saved.port || 4455})...`);
    obs.connect(saved).catch(() => {});
  }
});
