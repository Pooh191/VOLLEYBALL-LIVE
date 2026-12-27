/**
 * Zero-Download Direct Browser OBS WebSocket v5 Client
 * -------------------------------------------------------------------------
 * Connects directly from Chrome/Edge/Firefox on the SAME computer running OBS
 * to ws://127.0.0.1:4455 using native WebSocket + Web Crypto SHA-256.
 * No Node.js, no .bat file, no extra download required!
 *
 * Security:
 * - Strictly restricted to loopback (127.0.0.1 / localhost / ::1)
 * - Password is held in memory & sessionStorage only (cleared when tab closes, NEVER sent to Firestore)
 */

const META_KEY = 'vl_obs_direct_meta_v1';
const SESSION_PW_KEY = 'vl_obs_direct_pw_v1';

async function sha256Base64(input) {
  const bytes = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  const arr = new Uint8Array(hash);
  let bin = '';
  for (let i = 0; i < arr.length; i += 1) bin += String.fromCharCode(arr[i]);
  return btoa(bin);
}

async function makeAuthString(password, salt, challenge) {
  const secret = await sha256Base64(`${password}${salt}`);
  return sha256Base64(`${secret}${challenge}`);
}

export function loadDirectMeta() {
  try {
    const raw = localStorage.getItem(META_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      host: String(parsed.host || '127.0.0.1').trim(),
      port: Number(parsed.port) || 4455,
      autoReconnect: parsed.autoReconnect !== false,
    };
  } catch {
    return { host: '127.0.0.1', port: 4455, autoReconnect: true };
  }
}

export function saveDirectMeta(meta) {
  const clean = {
    host: String(meta.host || '127.0.0.1').trim(),
    port: Number(meta.port) || 4455,
    autoReconnect: meta.autoReconnect !== false,
  };
  try {
    localStorage.setItem(META_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
  return clean;
}

function getSessionPassword() {
  try {
    return sessionStorage.getItem(SESSION_PW_KEY) || '';
  } catch {
    return '';
  }
}

function setSessionPassword(pw) {
  try {
    if (pw) sessionStorage.setItem(SESSION_PW_KEY, pw);
    else sessionStorage.removeItem(SESSION_PW_KEY);
  } catch {
    // ignore
  }
}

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
    return { text: String(opts.text || 'VOLLEYBALL LIVE') };
  }
  if (kind === 'color_source_v3' || kind === 'color_source_v2') {
    return {
      color: Number(opts.color) || 0xff16100b,
      width: Number(opts.width) || 1920,
      height: Number(opts.height) || 1080,
    };
  }
  if (kind === 'image_source') {
    return { file: String(opts.file || '') };
  }
  return opts.settings && typeof opts.settings === 'object' ? opts.settings : {};
}

class BrowserObsClient {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.connecting = false;
    this.pending = new Map();
    this.reqSeq = 1;
    this.manualClose = false;
    const meta = loadDirectMeta();
    this.state = {
      connected: false,
      connecting: false,
      mode: 'direct',
      host: meta.host,
      port: meta.port,
      obsVersion: null,
      currentScene: null,
      scenes: [],
      streaming: false,
      streamTimecode: '00:00:00',
      recording: false,
      recordTimecode: '00:00:00',
      lastConnectedAt: null,
      lastError: null,
    };
  }

  getStatus() {
    return { ...this.state };
  }

  connect({ host = '127.0.0.1', port = 4455, password = '', remember = true } = {}) {
    const cleanHost = String(host || '127.0.0.1').trim();
    const isLoopback = cleanHost === '127.0.0.1' || cleanHost === 'localhost' || cleanHost === '::1';
    if (!isLoopback) {
      const msg = 'เพื่อความปลอดภัย อนุญาตเชื่อมต่อเฉพาะ OBS ในเครื่องนี้ (127.0.0.1 / localhost) เท่านั้น';
      this.state.lastError = msg;
      return Promise.reject(new Error(msg));
    }

    const cleanPort = Number(port) || 4455;
    const pw = password !== undefined && password !== '' ? String(password) : getSessionPassword();
    if (remember) {
      saveDirectMeta({ host: cleanHost, port: cleanPort, autoReconnect: true });
      if (password !== undefined && password !== '') setSessionPassword(pw);
    }

    this.manualClose = false;
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      const done = (ok, val) => {
        if (settled) return;
        settled = true;
        if (ok) resolve(val);
        else reject(val);
      };

      const url = `ws://${cleanHost}:${cleanPort}`;
      this.state.connecting = true;
      this.state.connected = false;
      this.state.host = cleanHost;
      this.state.port = cleanPort;
      this.state.lastError = null;

      let ws;
      try {
        ws = new WebSocket(url);
      } catch (err) {
        const msg = 'เบราว์เซอร์บล็อกการเชื่อมต่อตรงไปยัง OBS — ลองใช้ Chrome/Edge หรือสลับไปโหมด Bridge';
        this.state.connecting = false;
        this.state.lastError = msg;
        return done(false, new Error(msg));
      }
      this.ws = ws;

      const timer = setTimeout(() => {
        if (!this.connected) {
          const msg = `เชื่อมต่อ OBS (${url}) ไม่สำเร็จ — ตรวจว่าเปิด OBS และติ๊ก Tools → WebSocket Server Settings → Enable แล้ว`;
          this.state.connecting = false;
          this.state.lastError = msg;
          try { ws.close(); } catch {}
          done(false, new Error(msg));
        }
      }, 6000);

      ws.addEventListener('message', async (ev) => {
        let packet;
        try {
          packet = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        const { op, d } = packet;

        if (op === 0) {
          const identify = { rpcVersion: 1, eventSubscriptions: 1 | 4 | 8 | 64 | 128 };
          if (d?.authentication) {
            if (!pw) {
              clearTimeout(timer);
              const msg = 'OBS เปิดรหัสผ่านไว้ — กรุณากรอกรหัสผ่านจาก Tools → WebSocket Server Settings → Show Connect Info';
              this.state.connecting = false;
              this.state.lastError = msg;
              this.manualClose = true;
              ws.close();
              return done(false, new Error(msg));
            }
            identify.authentication = await makeAuthString(pw, d.authentication.salt, d.authentication.challenge);
          }
          ws.send(JSON.stringify({ op: 1, d: identify }));
        } else if (op === 2) {
          clearTimeout(timer);
          this.connected = true;
          this.state.connected = true;
          this.state.connecting = false;
          this.state.lastConnectedAt = new Date().toISOString();
          this.state.lastError = null;
          await this.refreshSnapshot().catch(() => {});
          done(true, this.getStatus());
        } else if (op === 5) {
          this.handleEvent(d?.eventType, d?.eventData || {});
        } else if (op === 7) {
          const entry = this.pending.get(d?.requestId);
          if (!entry) return;
          this.pending.delete(d.requestId);
          clearTimeout(entry.timer);
          if (d.requestStatus?.result) {
            entry.resolve(d.responseData || {});
          } else {
            entry.reject(new Error(d.requestStatus?.comment || `OBS error ${d.requestStatus?.code}`));
          }
        }
      });

      ws.addEventListener('error', () => {
        if (!this.connected) {
          clearTimeout(timer);
          const msg = `เชื่อมต่อ OBS (${url}) ไม่ได้ — ตรวจว่าเปิด OBS + เปิด WebSocket Server แล้ว หรือกด "อนุญาต" หากเบราว์เซอร์ถาม`;
          this.state.connecting = false;
          this.state.lastError = msg;
          done(false, new Error(msg));
        }
      });

      ws.addEventListener('close', (ev) => {
        clearTimeout(timer);
        this.connected = false;
        this.ws = null;
        this.state.connected = false;
        this.state.connecting = false;
        for (const [, entry] of this.pending) {
          clearTimeout(entry.timer);
          entry.reject(new Error('การเชื่อมต่อ OBS ถูกตัด'));
        }
        this.pending.clear();
        if (ev.code === 4009) {
          setSessionPassword('');
          const msg = 'รหัสผ่าน OBS WebSocket ไม่ถูกต้อง กรุณากรอกใหม่อีกครั้ง';
          this.state.lastError = msg;
          done(false, new Error(msg));
          return;
        }
        if (!settled) {
          done(false, new Error(this.state.lastError || `เชื่อมต่อ OBS ไม่ได้ (code ${ev.code})`));
        }
      });
    });
  }

  disconnect() {
    this.manualClose = true;
    setSessionPassword('');
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.connected = false;
    this.state.connected = false;
    this.state.connecting = false;
    this.state.lastError = null;
  }

  call(requestType, requestData = {}) {
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('ยังไม่ได้เชื่อมต่อกับ OBS Studio'));
    }
    const requestId = `br_${this.reqSeq++}_${Date.now()}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error(`คำสั่ง ${requestType} หมดเวลา`));
      }, 8000);
      this.pending.set(requestId, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
    });
  }

  handleEvent(eventType, data) {
    if (eventType === 'CurrentProgramSceneChanged') this.state.currentScene = data.sceneName || null;
    else if (eventType === 'SceneListChanged') this.state.scenes = (data.scenes || []).map((s) => s.sceneName).reverse();
    else if (eventType === 'StreamStateChanged') this.state.streaming = Boolean(data.outputActive);
    else if (eventType === 'RecordStateChanged') this.state.recording = Boolean(data.outputActive);
  }

  async refreshSnapshot() {
    if (!this.connected) return this.getStatus();
    const [ver, sceneList, streamStatus, recordStatus] = await Promise.all([
      this.call('GetVersion').catch(() => ({})),
      this.call('GetSceneList').catch(() => ({ scenes: [], currentProgramSceneName: null })),
      this.call('GetStreamStatus').catch(() => ({ outputActive: false, outputTimecode: '00:00:00' })),
      this.call('GetRecordStatus').catch(() => ({ outputActive: false, outputTimecode: '00:00:00' })),
    ]);
    this.state.obsVersion = ver.obsVersion || null;
    this.state.currentScene = sceneList.currentProgramSceneName || null;
    this.state.scenes = (sceneList.scenes || []).map((s) => s.sceneName).reverse();
    this.state.streaming = Boolean(streamStatus.outputActive);
    this.state.streamTimecode = streamStatus.outputTimecode || '00:00:00';
    this.state.recording = Boolean(recordStatus.outputActive);
    this.state.recordTimecode = recordStatus.outputTimecode || '00:00:00';
    return this.getStatus();
  }

  async ensureConnected() {
    if (this.connected) return true;
    const meta = loadDirectMeta();
    if (!meta.autoReconnect) return false;
    try {
      await this.connect({ host: meta.host, port: meta.port, password: getSessionPassword(), remember: false });
      return true;
    } catch {
      return false;
    }
  }

  async resolveInputKind(requestedKind) {
    if (requestedKind !== 'text') return requestedKind;
    try {
      const res = await this.call('GetInputKindList', { unversioned: false });
      const kinds = new Set(res.inputKinds || []);
      for (const candidate of ['text_gdiplus_v3', 'text_gdiplus_v2', 'text_ft2_source_v2']) {
        if (kinds.has(candidate)) return candidate;
      }
    } catch {}
    return 'text_gdiplus_v3';
  }

  async ensureSourceInScene({ sceneName, inputName, inputKind, settings, enabled = true, existingInputs, sceneItemsMap }) {
    const out = { createdSource: false, updatedSource: false, attachedItem: false };
    const resolvedKind = await this.resolveInputKind(inputKind);

    if (!existingInputs.has(inputName)) {
      await this.call('CreateInput', {
        sceneName,
        inputName,
        inputKind: resolvedKind,
        inputSettings: settings,
        sceneItemEnabled: enabled,
      });
      existingInputs.set(inputName, { inputName, inputKind: resolvedKind });
      out.createdSource = true;
      out.attachedItem = true;
      if (!sceneItemsMap.has(sceneName)) sceneItemsMap.set(sceneName, new Set());
      sceneItemsMap.get(sceneName).add(inputName);
      return out;
    }

    if (settings && Object.keys(settings).length > 0) {
      await this.call('SetInputSettings', { inputName, inputSettings: settings, overlay: true });
      out.updatedSource = true;
    }

    if (!sceneItemsMap.has(sceneName)) {
      const list = await this.call('GetSceneItemList', { sceneName }).catch(() => ({ sceneItems: [] }));
      sceneItemsMap.set(sceneName, new Set((list.sceneItems || []).map((i) => i.sourceName)));
    }

    if (!sceneItemsMap.get(sceneName).has(inputName)) {
      await this.call('CreateSceneItem', { sceneName, sourceName: inputName, sceneItemEnabled: enabled });
      sceneItemsMap.get(sceneName).add(inputName);
      out.attachedItem = true;
    }
    return out;
  }
}

const client = new BrowserObsClient();

export const obsDirect = {
  isConnected: () => client.connected,
  health: async () => ({
    ok: true,
    mode: 'direct',
    obsConnected: client.connected,
  }),
  status: async (refresh = false) => {
    if (!client.connected && refresh) await client.ensureConnected();
    const obs = refresh && client.connected ? await client.refreshSnapshot() : client.getStatus();
    return { ok: true, mode: 'direct', obs };
  },
  connectObs: async (params) => {
    const obs = await client.connect(params);
    return { ok: true, obs };
  },
  disconnectObs: async () => {
    client.disconnect();
    return { ok: true, obs: client.getStatus() };
  },
  startStream: async () => {
    await client.call('StartStream');
    return { ok: true, obs: await client.refreshSnapshot() };
  },
  stopStream: async () => {
    await client.call('StopStream');
    return { ok: true, obs: await client.refreshSnapshot() };
  },
  startRecord: async () => {
    await client.call('StartRecord');
    return { ok: true, obs: await client.refreshSnapshot() };
  },
  stopRecord: async () => {
    await client.call('StopRecord');
    return { ok: true, obs: await client.refreshSnapshot() };
  },
  switchScene: async (sceneName) => {
    await client.call('SetCurrentProgramScene', { sceneName: String(sceneName) });
    return { ok: true, obs: await client.refreshSnapshot() };
  },
  createScene: async (sceneName) => {
    await client.call('CreateScene', { sceneName: String(sceneName) });
    return { ok: true, obs: await client.refreshSnapshot() };
  },
  renameScene: async (sceneName, newSceneName) => {
    await client.call('SetSceneName', { sceneName: String(sceneName), newSceneName: String(newSceneName) });
    return { ok: true, obs: await client.refreshSnapshot() };
  },
  removeScene: async (sceneName) => {
    await client.call('RemoveScene', { sceneName: String(sceneName) });
    return { ok: true, obs: await client.refreshSnapshot() };
  },
  seedScenes: async (scenes = []) => {
    const current = await client.call('GetSceneList');
    const existing = new Set((current.scenes || []).map((s) => s.sceneName));
    const created = [];
    for (const name of scenes) {
      if (!name || existing.has(name)) continue;
      await client.call('CreateScene', { sceneName: String(name) });
      created.push(name);
    }
    return { ok: true, created, obs: await client.refreshSnapshot() };
  },
  getSceneItems: async (sceneName) => {
    const target = sceneName || client.state.currentScene;
    if (!target) throw new Error('ไม่พบ Scene ปัจจุบัน');
    const data = await client.call('GetSceneItemList', { sceneName: target });
    return { ok: true, sceneName: target, items: data.sceneItems || [] };
  },
  getInputs: async () => {
    const data = await client.call('GetInputList');
    return { ok: true, inputs: data.inputs || [] };
  },
  createSource: async (body) => {
    if (!client.connected) await client.ensureConnected();
    const sceneName = String(body.sceneName || client.state.currentScene || '').trim();
    const inputName = String(body.inputName || '').trim();
    const inputKind = String(body.inputKind || 'browser_source').trim();
    if (!sceneName) throw new Error('กรุณาเลือกฉากที่ต้องการเพิ่ม Source');
    if (!inputName) throw new Error('กรุณาตั้งชื่อ Source');

    const [sceneList, inputList] = await Promise.all([client.call('GetSceneList'), client.call('GetInputList')]);
    const existingScenes = new Set((sceneList.scenes || []).map((s) => s.sceneName));
    if (!existingScenes.has(sceneName)) await client.call('CreateScene', { sceneName });
    const existingInputs = new Map((inputList.inputs || []).map((i) => [i.inputName, i]));
    const outcome = await client.ensureSourceInScene({
      sceneName,
      inputName,
      inputKind,
      settings: buildInputSettings(inputKind, body),
      enabled: body.enabled !== false,
      existingInputs,
      sceneItemsMap: new Map(),
    });
    return { ok: true, outcome, obs: await client.refreshSnapshot() };
  },
  setupAll: async (layouts = []) => {
    if (!layouts.length) throw new Error('ไม่มีรายการฉากและ Overlay สำหรับตั้งค่า');
    const [sceneList, inputList] = await Promise.all([client.call('GetSceneList'), client.call('GetInputList')]);
    const existingScenes = new Set((sceneList.scenes || []).map((s) => s.sceneName));
    const existingInputs = new Map((inputList.inputs || []).map((i) => [i.inputName, i]));
    const sceneItemsMap = new Map();
    const summary = { createdScenes: [], createdSources: [], updatedSources: [], attachedItems: [] };

    for (const layout of layouts) {
      const sceneName = String(layout?.sceneName || '').trim();
      if (!sceneName) continue;
      if (!existingScenes.has(sceneName)) {
        await client.call('CreateScene', { sceneName });
        existingScenes.add(sceneName);
        summary.createdScenes.push(sceneName);
      }
      for (const src of Array.isArray(layout.sources) ? layout.sources : []) {
        const inputName = String(src?.name || '').trim();
        const inputKind = String(src?.kind || 'browser_source').trim();
        if (!inputName) continue;
        const out = await client.ensureSourceInScene({
          sceneName,
          inputName,
          inputKind,
          settings: buildInputSettings(inputKind, src),
          enabled: src.enabled !== false,
          existingInputs,
          sceneItemsMap,
        });
        if (out.createdSource) summary.createdSources.push(inputName);
        if (out.updatedSource && !summary.updatedSources.includes(inputName)) summary.updatedSources.push(inputName);
        if (out.attachedItem) summary.attachedItems.push(`${sceneName} → ${inputName}`);
      }
    }
    return { ok: true, summary, obs: await client.refreshSnapshot() };
  },
  toggleSceneItem: async (sceneName, sceneItemId, enabled) => {
    await client.call('SetSceneItemEnabled', {
      sceneName: String(sceneName),
      sceneItemId: Number(sceneItemId),
      sceneItemEnabled: Boolean(enabled),
    });
    return { ok: true };
  },
  removeSceneItem: async (sceneName, sceneItemId) => {
    await client.call('RemoveSceneItem', {
      sceneName: String(sceneName),
      sceneItemId: Number(sceneItemId),
    });
    return { ok: true };
  },
  refreshBrowserSource: async (inputName = '') => {
    const inputsData = await client.call('GetInputList', { inputKind: 'browser_source' });
    const target = inputName ? (inputsData.inputs || []).filter((i) => i.inputName === inputName) : (inputsData.inputs || []);
    const refreshed = [];
    for (const inp of target) {
      await client.call('PressInputPropertiesButton', { inputName: inp.inputName, propertyName: 'refreshnocache' });
      refreshed.push(inp.inputName);
    }
    return { ok: true, refreshed };
  },
};
