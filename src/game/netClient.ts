import { ClientMessage, PlayerCustomization, ServerMessage } from '../shared/types';

export type ConnStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

type Listener = (msg: ServerMessage) => void;
type StatusListener = (status: ConnStatus, pingMs: number, errorText?: string) => void;

export class NetClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private statusListeners = new Set<StatusListener>();
  private status: ConnStatus = 'disconnected';
  private pingMs = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private intentionalClose = false;
  private pendingAuth: { token?: string; nickname: string; customization?: PlayerCustomization } | null = null;
  private lastRoomId: string | null = null;

  connect(auth: { token?: string; nickname: string; customization?: PlayerCustomization }) {
    this.pendingAuth = auth;
    this.intentionalClose = false;
    this.openSocket();
  }

  private openSocket() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.setStatus('connecting');
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.setStatus('connected');
        if (this.pendingAuth) {
          this.send({ type: 'auth', ...this.pendingAuth });
        }
        if (this.pingTimer) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          this.send({ type: 'ping', t: Date.now() });
        }, 4000);
      };

      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(ev.data)) as ServerMessage;
        } catch {
          return;
        }
        if (msg.type === 'pong') {
          this.pingMs = Math.max(1, Date.now() - msg.t);
          this.emitStatus();
          return;
        }
        if (msg.type === 'room_joined') {
          this.lastRoomId = msg.room.id;
        } else if (msg.type === 'room_left') {
          this.lastRoomId = null;
        }
        for (const fn of this.listeners) {
          fn(msg);
        }
      };

      ws.onerror = () => {
        this.setStatus('error', 'WebSocket connection error');
      };

      ws.onclose = () => {
        this.ws = null;
        if (this.pingTimer) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        if (!this.intentionalClose) {
          this.setStatus('disconnected', 'Disconnected from multiplayer server. Reconnecting...');
          this.scheduleReconnect();
        }
      };
    } catch {
      this.setStatus('error', 'Unable to reach multiplayer server');
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.intentionalClose) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, 2500);
  }

  rejoinIfNeeded() {
    if (this.lastRoomId && this.ws?.readyState === WebSocket.OPEN) {
      this.send({ type: 'join_room', roomId: this.lastRoomId });
    }
  }

  send(msg: ClientMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        // ignore
      }
    }
  }

  onMessage(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onStatus(fn: StatusListener): () => void {
    this.statusListeners.add(fn);
    fn(this.status, this.pingMs);
    return () => this.statusListeners.delete(fn);
  }

  private setStatus(s: ConnStatus, err?: string) {
    this.status = s;
    this.emitStatus(err);
  }

  private emitStatus(err?: string) {
    for (const fn of this.statusListeners) fn(this.status, this.pingMs, err);
  }

  disconnect() {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.setStatus('disconnected');
  }
}

export const net = new NetClient();
