/**
 * OBS WebSocket v5 Client (Zero-Dependency using Node.js native WebSocket + crypto)
 * Connects strictly to local OBS Studio (default 127.0.0.1:4455).
 */

import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';

function sha256Base64(input) {
  return crypto.createHash('sha256').update(input, 'utf8').digest('base64');
}

function makeAuthString(password, salt, challenge) {
  const secret = sha256Base64(`${password}${salt}`);
  return sha256Base64(`${secret}${challenge}`);
}

export class ObsWsClient extends EventEmitter {
  constructor() {
    super();
    this.ws = null;
    this.connected = false;
    this.connecting = false;
    this.manualClose = false;
    this.pending = new Map();
    this.reqSeq = 1;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.config = { host: '127.0.0.1', port: 4455, password: '' };
    this.state = {
      connected: false,
      connecting: false,
      host: '127.0.0.1',
      port: 4455,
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

  setState(patch) {
    Object.assign(this.state, patch);
    this.emit('status', this.getStatus());
  }

  connect({ host = '127.0.0.1', port = 4455, password = '' } = {}) {
    // Safety: refuse non-loopback unless explicitly forced by env
    const isLoopback = host === '127.0.0.1' || host === 'localhost' || host === '::1';
    if (!isLoopback && process.env.ALLOW_NON_LOOPBACK_OBS !== '1') {
      const err = 'เพื่อความปลอดภัย Bridge อนุญาตเฉพาะการเชื่อมต่อไปยังเครื่องตัวเอง (127.0.0.1 / localhost) เท่านั้น';
      this.setState({ lastError: err, connecting: false, connected: false });
      return Promise.reject(new Error(err));
    }

    this.manualClose = false;
    this.config = { host, port: Number(port) || 4455, password: String(password || '') };
    clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      const settleOk = (v) => { if (!settled) { settled = true; resolve(v); } };
      const settleErr = (e) => { if (!settled) { settled = true; reject(e); } };

      const url = `ws://${this.config.host}:${this.config.port}`;
      this.setState({
        connecting: true,
        connected: false,
        host: this.config.host,
        port: this.config.port,
        lastError: null,
      });

      let ws;
      try {
        ws = new WebSocket(url);
      } catch (err) {
        this.setState({ connecting: false, connected: false, lastError: err.message });
        settleErr(err);
        return;
      }
      this.ws = ws;

      const connectTimeout = setTimeout(() => {
        if (!this.connected) {
          const msg = `หมดเวลารอเชื่อมต่อ OBS ที่ ${url} (ตรวจว่าเปิด OBS และเปิด WebSocket Server แล้ว)`;
          this.setState({ connecting: false, lastError: msg });
          try { ws.close(); } catch {}
          settleErr(new Error(msg));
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
          // Hello
          const identify = {
            rpcVersion: 1,
            // General(1) | Scenes(4) | Inputs(8) | Outputs(64) | SceneItems(128)
            eventSubscriptions: 1 | 4 | 8 | 64 | 128,
          };
          if (d?.authentication) {
            if (!this.config.password) {
              clearTimeout(connectTimeout);
              const msg = 'OBS ตั้งรหัสผ่าน WebSocket ไว้ กรุณากรอก Server Password';
              this.setState({ connecting: false, connected: false, lastError: msg });
              this.manualClose = true;
              ws.close();
              settleErr(new Error(msg));
              return;
            }
            identify.authentication = makeAuthString(
              this.config.password,
              d.authentication.salt,
              d.authentication.challenge
            );
          }
          ws.send(JSON.stringify({ op: 1, d: identify }));
        } else if (op === 2) {
          // Identified
          clearTimeout(connectTimeout);
          this.connected = true;
          this.connecting = false;
          this.reconnectAttempts = 0;
          this.setState({
            connected: true,
            connecting: false,
            lastConnectedAt: new Date().toISOString(),
            lastError: null,
          });
          await this.refreshSnapshot().catch(() => {});
          settleOk(this.getStatus());
        } else if (op === 5) {
          // Event
          this.handleEvent(d?.eventType, d?.eventData || {});
        } else if (op === 7) {
          // RequestResponse
          const entry = this.pending.get(d?.requestId);
          if (!entry) return;
          this.pending.delete(d.requestId);
          clearTimeout(entry.timer);
          if (d.requestStatus?.result) {
            entry.resolve(d.responseData || {});
          } else {
            const msg = d.requestStatus?.comment || `OBS error code ${d.requestStatus?.code}`;
            entry.reject(new Error(msg));
          }
        }
      });

      ws.addEventListener('error', () => {
        const msg = `เชื่อมต่อ OBS WebSocket ไม่ได้ (${url})`;
        if (!this.connected) {
          clearTimeout(connectTimeout);
          this.setState({ connecting: false, connected: false, lastError: msg });
          settleErr(new Error(msg));
        } else {
          this.setState({ lastError: msg });
        }
      });

      ws.addEventListener('close', (ev) => {
        clearTimeout(connectTimeout);
        const wasConnected = this.connected;
        this.connected = false;
        this.ws = null;
        for (const [, entry] of this.pending) {
          clearTimeout(entry.timer);
          entry.reject(new Error('การเชื่อมต่อ OBS ถูกตัด'));
        }
        this.pending.clear();

        // 4009 = Authentication failed
        if (ev.code === 4009) {
          const msg = 'รหัสผ่าน OBS WebSocket ไม่ถูกต้อง (Authentication failed)';
          this.manualClose = true;
          this.setState({ connected: false, connecting: false, lastError: msg });
          settleErr(new Error(msg));
          return;
        }

        const msg = this.manualClose
          ? null
          : this.state.lastError || `ตัดการเชื่อมต่อจาก OBS (code ${ev.code})`;
        this.setState({ connected: false, connecting: false, lastError: msg });

        if (!this.manualClose && (wasConnected || this.reconnectAttempts > 0)) {
          this.scheduleReconnect();
        }
        settleErr(new Error(msg || 'OBS disconnected'));
      });
    });
  }

  scheduleReconnect() {
    clearTimeout(this.reconnectTimer);
    this.reconnectAttempts = Math.min(this.reconnectAttempts + 1, 6);
    const delay = Math.min(2000 * this.reconnectAttempts, 10000);
    this.reconnectTimer = setTimeout(() => {
      if (this.manualClose || this.connected) return;
      this.connect(this.config).catch(() => {});
    }, delay);
  }

  disconnect() {
    this.manualClose = true;
    clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.connected = false;
    this.setState({ connected: false, connecting: false, lastError: null });
  }

  call(requestType, requestData = {}) {
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error('ยังไม่ได้เชื่อมต่อกับ OBS Studio'));
    }
    const requestId = `req_${this.reqSeq++}_${Date.now()}`;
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
    if (eventType === 'CurrentProgramSceneChanged') {
      this.setState({ currentScene: data.sceneName || null });
    } else if (eventType === 'SceneListChanged') {
      const scenes = (data.scenes || []).map((s) => s.sceneName).reverse();
      this.setState({ scenes });
    } else if (eventType === 'StreamStateChanged') {
      this.setState({ streaming: Boolean(data.outputActive) });
    } else if (eventType === 'RecordStateChanged') {
      this.setState({ recording: Boolean(data.outputActive) });
    } else if (eventType === 'SceneItemEnableStateChanged') {
      this.emit('sceneItemChanged', data);
    }
  }

  async refreshSnapshot() {
    if (!this.connected) return this.getStatus();
    const [ver, sceneList, streamStatus, recordStatus] = await Promise.all([
      this.call('GetVersion').catch(() => ({})),
      this.call('GetSceneList').catch(() => ({ scenes: [], currentProgramSceneName: null })),
      this.call('GetStreamStatus').catch(() => ({ outputActive: false, outputTimecode: '00:00:00' })),
      this.call('GetRecordStatus').catch(() => ({ outputActive: false, outputTimecode: '00:00:00' })),
    ]);

    const scenes = (sceneList.scenes || []).map((s) => s.sceneName).reverse();
    this.setState({
      obsVersion: ver.obsVersion || null,
      currentScene: sceneList.currentProgramSceneName || null,
      scenes,
      streaming: Boolean(streamStatus.outputActive),
      streamTimecode: streamStatus.outputTimecode || '00:00:00',
      recording: Boolean(recordStatus.outputActive),
      recordTimecode: recordStatus.outputTimecode || '00:00:00',
    });
    return this.getStatus();
  }
}
