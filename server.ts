import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  ActiveJob,
  ActivityType,
  ChatMessage,
  ClientMessage,
  JobId,
  PlayerCustomization,
  PlayerNetState,
  PlayerProfile,
  PropState,
  RoomSnapshot,
  RoomSummary,
  ServerMessage,
  VehicleState,
  VehicleType,
} from './src/shared/types.ts';
import {
  APARTMENT_RENT_COST,
  DEFAULT_CUSTOMIZATION,
  JOBS,
  MAX_ROOM_PLAYERS,
  PLAYER_COLORS,
  SHOP_ITEMS,
  VEHICLE_CATALOG,
  WORLD_HALF_SIZE,
} from './src/shared/constants.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

interface StoreSchema {
  profiles: Record<string, PlayerProfile>; // keyed by token
  accountsById: Record<string, string>; // accountId -> token
}

let store: StoreSchema = { profiles: {}, accountsById: {} };

function loadStore() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as StoreSchema;
      if (parsed && typeof parsed === 'object' && parsed.profiles) {
        store = parsed;
      }
    }
  } catch (err) {
    console.warn('Could not load store.json, starting fresh:', err);
  }
}

let saveTimer: NodeJS.Timeout | null = null;
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = STORE_PATH + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
      fs.renameSync(tmp, STORE_PATH);
    } catch (err) {
      console.error('Failed to persist store.json:', err);
    }
  }, 400);
}

loadStore();

function safeText(input: unknown, maxLen: number, fallback = ''): string {
  if (typeof input !== 'string') return fallback;
  return input.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen) || fallback;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function safeCustomization(c?: Partial<PlayerCustomization>): PlayerCustomization {
  const validModels = new Set(['male-a', 'male-c', 'female-a', 'female-c', 'robot']);
  const validHats = new Set(['none', 'cap', 'crown', 'hardhat', 'chef', 'tophat', 'beanie']);
  const validGlasses = new Set(['none', 'shades', 'nerd', 'visor', 'gold']);
  const validAcc = new Set(['none', 'backpack', 'scarf', 'cape', 'wings']);
  const validOutfits = new Set(['casual', 'suit', 'sport', 'worker', 'chef', 'police', 'clown', 'gold']);
  const hex = (v: unknown, fb: string) =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fb;

  return {
    model: c?.model && validModels.has(c.model) ? c.model : DEFAULT_CUSTOMIZATION.model,
    shirtColor: hex(c?.shirtColor, DEFAULT_CUSTOMIZATION.shirtColor),
    pantsColor: hex(c?.pantsColor, DEFAULT_CUSTOMIZATION.pantsColor),
    skinTint: hex(c?.skinTint, DEFAULT_CUSTOMIZATION.skinTint),
    hairColor: hex(c?.hairColor, DEFAULT_CUSTOMIZATION.hairColor),
    shoeColor: hex(c?.shoeColor, DEFAULT_CUSTOMIZATION.shoeColor),
    outfit: c?.outfit && validOutfits.has(c.outfit) ? c.outfit : 'casual',
    hat: c?.hat && validHats.has(c.hat) ? c.hat : 'none',
    glasses: c?.glasses && validGlasses.has(c.glasses) ? c.glasses : 'none',
    accessory: c?.accessory && validAcc.has(c.accessory) ? c.accessory : 'none',
  };
}

function addBankEntry(profile: PlayerProfile, amount: number, reason: string) {
  profile.money = Math.max(0, Math.round(profile.money + amount));
  profile.bankHistory.unshift({
    id: crypto.randomUUID().slice(0, 8),
    amount: Math.round(amount),
    reason: safeText(reason, 60, 'Transaction'),
    at: Date.now(),
  });
  if (profile.bankHistory.length > 30) {
    profile.bankHistory.length = 30;
  }
}

function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function createInitialVehicles(): VehicleState[] {
  const spawns: Array<{ type: VehicleType; x: number; z: number; yaw: number; color?: string }> = [
    { type: 'taxi', x: 12, z: 16, yaw: Math.PI / 2 },
    { type: 'sedan', x: -12, z: 16, yaw: -Math.PI / 2, color: '#3b82f6' },
    { type: 'sports', x: 40, z: 30, yaw: 0, color: '#ef4444' },
    { type: 'delivery', x: 34, z: 14, yaw: Math.PI / 2 },
    { type: 'police', x: -24, z: 6, yaw: Math.PI / 2 },
    { type: 'police_sedan', x: -24, z: 12, yaw: Math.PI / 2 },
    { type: 'police_suv', x: -33, z: -10, yaw: Math.PI / 2 },
    { type: 'police_van', x: -24, z: -10, yaw: Math.PI / 2 },
    { type: 'police_moto', x: -24, z: -2, yaw: Math.PI / 2 },
    { type: 'ambulance', x: -34, z: 28, yaw: Math.PI / 2 },
    { type: 'suv', x: -34, z: -26, yaw: 0 },
    { type: 'van', x: 72, z: -26, yaw: Math.PI },
    { type: 'truck', x: 72, z: 30, yaw: Math.PI },
    { type: 'race', x: 46, z: 30, yaw: 0, color: '#8b5cf6' },
    { type: 'firetruck', x: -82, z: 34, yaw: Math.PI / 2 },
  ];

  return spawns.map((s, idx) => {
    const spec = VEHICLE_CATALOG.find((v) => v.type === s.type) ?? VEHICLE_CATALOG[0];
    return {
      id: `veh_${idx + 1}_${s.type}`,
      type: spec.type,
      modelFile: spec.modelFile,
      color: s.color ?? spec.defaultColor,
      x: s.x,
      y: 0,
      z: s.z,
      yaw: s.yaw,
      pitch: 0,
      roll: 0,
      speed: 0,
      steer: 0,
      lightsOn: false,
      hornAt: 0,
      doorOpen: false,
      driverId: null,
      passengers: [],
      ownerId: null,
      plate: `CL-${100 + idx}`,
      maxSpeed: spec.maxSpeed,
      accel: spec.accel,
      price: spec.price,
    };
  });
}

function createInitialProps(): PropState[] {
  const list: PropState[] = [];
  const push = (kind: PropState['kind'], x: number, z: number, y = 0.5) => {
    list.push({
      id: `prop_${list.length + 1}_${kind}`,
      kind,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      carrierId: null,
      ownerJobId: null,
      updatedAt: Date.now(),
    });
  };
  // Plaza & fun physics props
  push('football', 0, -58, 0.35);
  push('basketball', -22, -57, 0.35);
  push('cart', 38, -28, 0.5);
  push('cart', 44, -28, 0.5);
  push('cart', 41, -35, 0.5);
  push('box', 6, 4, 0.45);
  push('box', 8, 4, 0.45);
  push('pizza', 39, 6, 0.45);
  push('cone', -6, 12, 0.4);
  push('cone', -4, 12, 0.4);
  push('cone', 78, 36, 0.4);
  push('cone', 82, 36, 0.4);
  push('crate', 76, 40, 0.55);
  push('crate', 79, 44, 0.55);
  push('barrier', 84, 30, 0.5);
  return list;
}

interface Room {
  id: string;
  name: string;
  hostId: string;
  isPrivate: boolean;
  maxPlayers: number;
  status: 'lobby' | 'playing';
  timeOfDay: number; // 0..24
  weather: 'clear' | 'rain';
  players: Map<string, PlayerNetState>;
  vehicles: Map<string, VehicleState>;
  props: Map<string, PropState>;
  activeJobs: Map<string, ActiveJob>;
  messages: ChatMessage[];
  scores: RoomSnapshot['scores'];
  activity: RoomSnapshot['activity'];
  createdAt: number;
}

interface ClientConn {
  ws: WebSocket;
  playerId: string;
  accountId: string | null;
  token: string | null;
  roomId: string | null;
  lastMsgAt: number;
  alive: boolean;
}

const rooms = new Map<string, Room>();
const clients = new Map<string, ClientConn>();

function send(conn: ClientConn | undefined, msg: ServerMessage) {
  if (!conn || conn.ws.readyState !== WebSocket.OPEN) return;
  try {
    conn.ws.send(JSON.stringify(msg));
  } catch {
    // ignore closed socket error
  }
}

function broadcastRoom(room: Room, msg: ServerMessage, excludeId?: string) {
  const payload = JSON.stringify(msg);
  for (const playerId of room.players.keys()) {
    if (excludeId && playerId === excludeId) continue;
    const c = clients.get(playerId);
    if (c && c.ws.readyState === WebSocket.OPEN) {
      try {
        c.ws.send(payload);
      } catch {
        // ignore
      }
    }
  }
}

function roomSummary(room: Room): RoomSummary {
  const host = room.players.get(room.hostId);
  return {
    id: room.id,
    name: room.name,
    hostId: room.hostId,
    hostName: host?.nickname ?? 'Host',
    isPrivate: room.isPrivate,
    playerCount: room.players.size,
    maxPlayers: room.maxPlayers,
    status: room.status,
    timeOfDay: room.timeOfDay,
    weather: room.weather,
  };
}

function snapshotRoom(room: Room): RoomSnapshot {
  return {
    id: room.id,
    name: room.name,
    hostId: room.hostId,
    isPrivate: room.isPrivate,
    maxPlayers: room.maxPlayers,
    status: room.status,
    timeOfDay: room.timeOfDay,
    weather: room.weather,
    players: Array.from(room.players.values()),
    vehicles: Array.from(room.vehicles.values()),
    props: Array.from(room.props.values()),
    activeJobs: Array.from(room.activeJobs.values()),
    messages: room.messages.slice(-40),
    scores: { ...room.scores },
    activity: { ...room.activity },
  };
}

function pushSystemMsg(room: Room, text: string) {
  const msg: ChatMessage = {
    id: crypto.randomUUID().slice(0, 8),
    fromId: 'system',
    fromName: 'CITY',
    text: safeText(text, 200),
    at: Date.now(),
    system: true,
  };
  room.messages.push(msg);
  if (room.messages.length > 60) room.messages.shift();
  broadcastRoom(room, { type: 'chat_message', message: msg });
}

function leaveCurrentRoom(conn: ClientConn) {
  if (!conn.roomId) return;
  const room = rooms.get(conn.roomId);
  conn.roomId = null;
  if (!room) return;

  const p = room.players.get(conn.playerId);
  if (p) {
    // Release any vehicle driven by this player
    for (const v of room.vehicles.values()) {
      if (v.driverId === p.id) {
        v.driverId = null;
        v.speed = 0;
        broadcastRoom(room, { type: 'vehicle_updated', vehicle: { id: v.id, driverId: null, speed: 0 } });
      }
      if (v.passengers.includes(p.id)) {
        v.passengers = v.passengers.filter((id) => id !== p.id);
        broadcastRoom(room, { type: 'vehicle_updated', vehicle: { id: v.id, passengers: v.passengers } });
      }
    }
    // Release any carried prop
    for (const pr of room.props.values()) {
      if (pr.carrierId === p.id) {
        pr.carrierId = null;
        broadcastRoom(room, { type: 'prop_updated', prop: pr });
      }
    }
    room.players.delete(conn.playerId);
    broadcastRoom(room, { type: 'player_left', playerId: conn.playerId });
    pushSystemMsg(room, `${p.nickname} left the city`);
  }

  if (room.players.size === 0) {
    rooms.delete(room.id);
  } else if (room.hostId === conn.playerId) {
    const nextHost = room.players.keys().next().value;
    if (nextHost) {
      room.hostId = nextHost;
      broadcastRoom(room, { type: 'room_state', room: { id: room.id, hostId: nextHost } });
    }
  }
}

function getOrCreateProfile(token?: string, nickname?: string, customization?: Partial<PlayerCustomization>): PlayerProfile {
  if (token && store.profiles[token]) {
    const existing = store.profiles[token];
    if (nickname) existing.nickname = safeText(nickname, 18, existing.nickname);
    if (customization) existing.customization = safeCustomization(customization);
    scheduleSave();
    return existing;
  }
  const newToken = crypto.randomBytes(24).toString('hex');
  const accountId = 'acc_' + crypto.randomBytes(6).toString('hex');
  const profile: PlayerProfile = {
    accountId,
    token: newToken,
    nickname: safeText(nickname, 18, `Player${crypto.randomInt(100, 999)}`),
    money: 2500,
    xp: 0,
    level: 1,
    ownedVehicles: ['sedan'],
    ownedItems: [],
    ownedFurniture: [],
    apartmentRented: false,
    apartmentTier: 1,
    customization: safeCustomization(customization),
    friends: [],
    jobStats: {},
    bankHistory: [
      { id: crypto.randomUUID().slice(0, 8), amount: 2500, reason: 'Welcome Bonus', at: Date.now() },
    ],
    createdAt: Date.now(),
  };
  store.profiles[newToken] = profile;
  store.accountsById[accountId] = newToken;
  scheduleSave();
  return profile;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    let totalPlayers = 0;
    for (const r of rooms.values()) totalPlayers += r.players.size;
    res.json({ ok: true, rooms: rooms.size, players: totalPlayers, time: Date.now() });
  });

  app.get('/api/rooms', (_req, res) => {
    const list = Array.from(rooms.values())
      .filter((r) => !r.isPrivate)
      .map(roomSummary);
    res.json({ rooms: list });
  });

  app.get('/api/profile/:accountId', (req, res) => {
    const tok = store.accountsById[String(req.params.accountId || '')];
    const prof = tok ? store.profiles[tok] : undefined;
    if (!prof) return res.status(404).json({ error: 'Not found' });
    res.json({
      accountId: prof.accountId,
      nickname: prof.nickname,
      level: prof.level,
      customization: prof.customization,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = 'p_' + crypto.randomBytes(6).toString('hex');
    const conn: ClientConn = {
      ws,
      playerId,
      accountId: null,
      token: null,
      roomId: null,
      lastMsgAt: Date.now(),
      alive: true,
    };
    clients.set(playerId, conn);

    ws.on('pong', () => {
      conn.alive = true;
    });

    ws.on('message', (data) => {
      conn.alive = true;
      conn.lastMsgAt = Date.now();
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      handleClientMessage(conn, msg);
    });

    ws.on('close', () => {
      leaveCurrentRoom(conn);
      clients.delete(playerId);
    });
  });

  // Periodic room time progression & heartbeat
  setInterval(() => {
    for (const conn of clients.values()) {
      if (!conn.alive) {
        conn.ws.terminate();
        continue;
      }
      conn.alive = false;
      try {
        conn.ws.ping();
      } catch {
        // ignore
      }
    }
    // Slowly advance city daylight clock (1 full day every ~16 minutes)
    for (const room of rooms.values()) {
      if (room.status === 'playing') {
        room.timeOfDay = (room.timeOfDay + 0.025) % 24;
      }
    }
  }, 15000);

  // Vite middlewares in dev, static dist in prod
  if (!isProd) {
    const publicModelsDir = path.resolve(process.cwd(), 'public', 'models');
    app.use('/models', (req, res, next) => {
      const target = path.join(publicModelsDir, decodeURIComponent(req.path));
      if (!target.startsWith(publicModelsDir) || !fs.existsSync(target)) {
        return res.status(404).end();
      }
      next();
    });
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distModelsDir = path.join(distDir, 'models');
    app.use(express.static(distDir));
    app.use('/models', (_req, res) => {
      res.status(404).end();
    });
    app.get('*', (req, res) => {
      if (req.path.startsWith('/models/')) {
        const target = path.join(distModelsDir, decodeURIComponent(req.path.slice('/models/'.length)));
        if (!target.startsWith(distModelsDir) || !fs.existsSync(target)) {
          return res.status(404).end();
        }
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CRAZY LIFE server listening on http://0.0.0.0:${PORT} (WebSocket /ws)`);
  });
}

function handleClientMessage(conn: ClientConn, msg: ClientMessage) {
  if (msg.type === 'ping') {
    send(conn, { type: 'pong', t: Number(msg.t) || Date.now(), serverTime: Date.now() });
    return;
  }

  if (msg.type === 'auth') {
    const profile = getOrCreateProfile(msg.token, msg.nickname, msg.customization);
    conn.accountId = profile.accountId;
    conn.token = profile.token;
    send(conn, { type: 'auth_ok', profile, playerId: conn.playerId });
    return;
  }

  const profile = conn.token ? store.profiles[conn.token] : undefined;
  if (!profile) {
    send(conn, { type: 'room_error', message: 'Not authenticated' });
    return;
  }

  if (msg.type === 'list_rooms') {
    const list = Array.from(rooms.values())
      .filter((r) => !r.isPrivate)
      .map(roomSummary);
    send(conn, { type: 'rooms_list', rooms: list });
    return;
  }

  if (msg.type === 'create_room') {
    leaveCurrentRoom(conn);
    let id = makeRoomCode();
    while (rooms.has(id)) id = makeRoomCode();

    const maxPlayers = Math.round(clamp(msg.maxPlayers ?? MAX_ROOM_PLAYERS, 2, MAX_ROOM_PLAYERS));
    const room: Room = {
      id,
      name: safeText(msg.name, 28, `${profile.nickname}'s City`),
      hostId: conn.playerId,
      isPrivate: Boolean(msg.isPrivate),
      maxPlayers,
      status: 'lobby',
      timeOfDay: 11.5,
      weather: 'clear',
      players: new Map(),
      vehicles: new Map(createInitialVehicles().map((v) => [v.id, v])),
      props: new Map(createInitialProps().map((p) => [p.id, p])),
      activeJobs: new Map(),
      messages: [],
      scores: { footballRed: 0, footballBlue: 0, basketball: 0 },
      activity: { type: 'none', endsAt: 0, data: {} },
      createdAt: Date.now(),
    };
    rooms.set(id, room);
    joinRoomInternal(conn, profile, room);
    return;
  }

  if (msg.type === 'join_room') {
    const targetId = safeText(msg.roomId, 12).toUpperCase();
    const room = rooms.get(targetId);
    if (!room) {
      send(conn, { type: 'room_error', message: `Room ${targetId} not found` });
      return;
    }
    if (room.players.size >= room.maxPlayers && !room.players.has(conn.playerId)) {
      send(conn, { type: 'room_error', message: 'Room is full (8/8)' });
      return;
    }
    leaveCurrentRoom(conn);
    joinRoomInternal(conn, profile, room);
    return;
  }

  if (msg.type === 'leave_room') {
    leaveCurrentRoom(conn);
    send(conn, { type: 'room_left' });
    return;
  }

  // Profile-level customization / shopping can work inside or outside room
  if (msg.type === 'player_customize') {
    profile.customization = safeCustomization(msg.customization);
    if (msg.nickname) {
      profile.nickname = safeText(msg.nickname, 18, profile.nickname);
    }
    scheduleSave();
    send(conn, { type: 'profile_updated', profile });
    if (conn.roomId) {
      const room = rooms.get(conn.roomId);
      const p = room?.players.get(conn.playerId);
      if (room && p) {
        p.customization = profile.customization;
        p.nickname = profile.nickname;
        broadcastRoom(room, {
          type: 'player_updated',
          player: { id: p.id, customization: p.customization, nickname: p.nickname },
        });
      }
    }
    return;
  }

  if (msg.type === 'shop_buy') {
    if (msg.itemType === 'apartment') {
      if (profile.apartmentRented) {
        send(conn, { type: 'toast', text: 'Apartment already rented', tone: 'info' });
        return;
      }
      if (profile.money < APARTMENT_RENT_COST) {
        send(conn, { type: 'toast', text: 'Not enough money', tone: 'error' });
        return;
      }
      addBankEntry(profile, -APARTMENT_RENT_COST, 'Apartment Rent');
      profile.apartmentRented = true;
      scheduleSave();
      send(conn, { type: 'profile_updated', profile });
      send(conn, { type: 'toast', text: 'Apartment rented!', tone: 'success' });
      return;
    }

    if (msg.itemType === 'vehicle') {
      const veh = VEHICLE_CATALOG.find((v) => v.type === msg.itemId);
      if (!veh) return;
      if (profile.ownedVehicles.includes(veh.type)) {
        send(conn, { type: 'toast', text: 'Vehicle already owned', tone: 'info' });
        return;
      }
      if (profile.money < veh.price) {
        send(conn, { type: 'toast', text: 'Not enough money', tone: 'error' });
        return;
      }
      addBankEntry(profile, -veh.price, `Bought ${veh.label}`);
      profile.ownedVehicles.push(veh.type);
      scheduleSave();
      send(conn, { type: 'profile_updated', profile });
      send(conn, { type: 'toast', text: `Bought ${veh.label}!`, tone: 'success' });
      return;
    }

    if (msg.itemType === 'item' || msg.itemType === 'furniture') {
      const item = SHOP_ITEMS.find((i) => i.id === msg.itemId);
      if (!item) return;
      const list = msg.itemType === 'furniture' ? profile.ownedFurniture : profile.ownedItems;
      if (list.includes(item.id)) {
        send(conn, { type: 'toast', text: 'Already owned', tone: 'info' });
        return;
      }
      if (profile.money < item.price) {
        send(conn, { type: 'toast', text: 'Not enough money', tone: 'error' });
        return;
      }
      addBankEntry(profile, -item.price, `Bought ${item.label}`);
      list.push(item.id);
      scheduleSave();
      send(conn, { type: 'profile_updated', profile });
      send(conn, { type: 'toast', text: `Bought ${item.label}!`, tone: 'success' });
      return;
    }
    return;
  }

  if (msg.type === 'friend_add') {
    const targetId = safeText(msg.friendAccountId, 32);
    if (!targetId || targetId === profile.accountId) return;
    if (!profile.friends.includes(targetId)) {
      profile.friends.push(targetId);
      scheduleSave();
      send(conn, { type: 'profile_updated', profile });
      send(conn, { type: 'toast', text: 'Friend added!', tone: 'success' });
    }
    return;
  }

  // Room-scoped events
  const room = conn.roomId ? rooms.get(conn.roomId) : undefined;
  const self = room?.players.get(conn.playerId);
  if (!room || !self) return;

  switch (msg.type) {
    case 'toggle_ready': {
      self.ready = Boolean(msg.ready);
      broadcastRoom(room, { type: 'player_updated', player: { id: self.id, ready: self.ready } });
      break;
    }
    case 'start_game': {
      if (room.hostId === self.id || room.status === 'lobby') {
        room.status = 'playing';
        broadcastRoom(room, { type: 'room_state', room: { id: room.id, status: 'playing' } });
        pushSystemMsg(room, 'Welcome to CRAZY LIFE! Work, drive, dance, and cause chaos.');
      }
      break;
    }
    case 'player_update': {
      self.x = clamp(msg.x, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      self.y = clamp(msg.y, -5, 45);
      self.z = clamp(msg.z, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      self.yaw = Number.isFinite(msg.yaw) ? msg.yaw : self.yaw;
      self.pitch = clamp(msg.pitch, -1.45, 1.45);
      self.vx = clamp(msg.vx, -45, 45);
      self.vy = clamp(msg.vy, -45, 45);
      self.vz = clamp(msg.vz, -45, 45);
      self.state = msg.state;
      self.emote = safeText(msg.emote, 24);
      self.emoteAt = Number(msg.emoteAt) || 0;
      self.ragdollSpin = Number.isFinite(msg.ragdollSpin) ? msg.ragdollSpin : 0;

      broadcastRoom(
        room,
        {
          type: 'player_updated',
          player: {
            id: self.id,
            x: self.x,
            y: self.y,
            z: self.z,
            yaw: self.yaw,
            pitch: self.pitch,
            vx: self.vx,
            vy: self.vy,
            vz: self.vz,
            state: self.state,
            emote: self.emote,
            emoteAt: self.emoteAt,
            ragdollSpin: self.ragdollSpin,
          },
        },
        self.id
      );
      break;
    }
    case 'vehicle_spawn': {
      const spec = VEHICLE_CATALOG.find((v) => v.type === msg.vehicleType);
      if (!spec) return;
      if (spec.price > 0 && !profile.ownedVehicles.includes(spec.type)) {
        send(conn, { type: 'toast', text: 'Buy this vehicle first', tone: 'warn' });
        return;
      }
      // Check if player already spawned one -> move it
      const existing = Array.from(room.vehicles.values()).find((v) => v.ownerId === self.id);
      const sx = clamp(self.x + Math.sin(self.yaw) * 5, -WORLD_HALF_SIZE + 8, WORLD_HALF_SIZE - 8);
      const sz = clamp(self.z + Math.cos(self.yaw) * 5, -WORLD_HALF_SIZE + 8, WORLD_HALF_SIZE - 8);
      if (existing && !existing.driverId) {
        room.vehicles.delete(existing.id);
      }
      const veh: VehicleState = {
        id: `veh_spawn_${crypto.randomBytes(3).toString('hex')}`,
        type: spec.type,
        modelFile: spec.modelFile,
        color: spec.defaultColor,
        x: sx,
        y: 0,
        z: sz,
        yaw: self.yaw,
        pitch: 0,
        roll: 0,
        speed: 0,
        steer: 0,
        lightsOn: false,
        hornAt: 0,
        doorOpen: false,
        driverId: null,
        passengers: [],
        ownerId: self.id,
        plate: profile.nickname.slice(0, 4).toUpperCase() + '-' + crypto.randomInt(10, 99),
        maxSpeed: spec.maxSpeed,
        accel: spec.accel,
        price: spec.price,
      };
      room.vehicles.set(veh.id, veh);
      broadcastRoom(room, { type: 'vehicle_added', vehicle: veh });
      send(conn, { type: 'toast', text: `${spec.label} delivered!`, tone: 'success' });
      break;
    }
    case 'vehicle_enter': {
      const veh = room.vehicles.get(msg.vehicleId);
      if (!veh || self.vehicleId) return;
      if (!veh.driverId) {
        veh.driverId = self.id;
        self.vehicleId = veh.id;
        self.seatIndex = 0;
        self.state = 'drive';
      } else if (veh.passengers.length < 3 && !veh.passengers.includes(self.id)) {
        veh.passengers.push(self.id);
        self.vehicleId = veh.id;
        self.seatIndex = veh.passengers.length;
        self.state = 'sit';
      } else {
        return;
      }
      broadcastRoom(room, {
        type: 'vehicle_updated',
        vehicle: { id: veh.id, driverId: veh.driverId, passengers: veh.passengers },
      });
      broadcastRoom(room, {
        type: 'player_updated',
        player: { id: self.id, vehicleId: self.vehicleId, seatIndex: self.seatIndex, state: self.state },
      });
      break;
    }
    case 'vehicle_exit': {
      if (!self.vehicleId) return;
      const veh = room.vehicles.get(self.vehicleId);
      if (veh) {
        if (veh.driverId === self.id) {
          veh.driverId = null;
          veh.speed = 0;
        }
        veh.passengers = veh.passengers.filter((id) => id !== self.id);
        self.x = clamp(veh.x + Math.cos(veh.yaw) * 2.4, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
        self.z = clamp(veh.z - Math.sin(veh.yaw) * 2.4, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
        self.y = 0;
        broadcastRoom(room, {
          type: 'vehicle_updated',
          vehicle: { id: veh.id, driverId: veh.driverId, passengers: veh.passengers, speed: veh.speed },
        });
      }
      self.vehicleId = null;
      self.seatIndex = 0;
      self.state = 'idle';
      broadcastRoom(room, {
        type: 'player_updated',
        player: { id: self.id, vehicleId: null, seatIndex: 0, state: 'idle', x: self.x, y: self.y, z: self.z },
      });
      break;
    }
    case 'vehicle_update': {
      const veh = room.vehicles.get(msg.vehicleId);
      if (!veh || veh.driverId !== self.id) return;
      veh.x = clamp(msg.x, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      veh.y = clamp(msg.y, -1, 10);
      veh.z = clamp(msg.z, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      veh.yaw = Number.isFinite(msg.yaw) ? msg.yaw : veh.yaw;
      veh.pitch = clamp(msg.pitch, -0.5, 0.5);
      veh.roll = clamp(msg.roll, -0.5, 0.5);
      veh.speed = clamp(msg.speed, -20, veh.maxSpeed + 8);
      veh.steer = clamp(msg.steer, -1, 1);
      veh.lightsOn = Boolean(msg.lightsOn);
      veh.doorOpen = Boolean(msg.doorOpen);
      veh.sirenOn = Boolean(msg.sirenOn);
      broadcastRoom(
        room,
        {
          type: 'vehicle_updated',
          vehicle: {
            id: veh.id,
            x: veh.x,
            y: veh.y,
            z: veh.z,
            yaw: veh.yaw,
            pitch: veh.pitch,
            roll: veh.roll,
            speed: veh.speed,
            steer: veh.steer,
            lightsOn: veh.lightsOn,
            doorOpen: veh.doorOpen,
            sirenOn: veh.sirenOn,
          },
        },
        self.id
      );
      break;
    }
    case 'vehicle_horn': {
      const veh = room.vehicles.get(msg.vehicleId);
      if (!veh) return;
      veh.hornAt = Date.now();
      broadcastRoom(room, { type: 'vehicle_updated', vehicle: { id: veh.id, hornAt: veh.hornAt } });
      break;
    }
    case 'prop_pickup': {
      const prop = room.props.get(msg.propId);
      if (!prop || prop.carrierId) return;
      prop.carrierId = self.id;
      prop.updatedAt = Date.now();
      self.heldPropId = prop.id;
      broadcastRoom(room, { type: 'prop_updated', prop });
      broadcastRoom(room, { type: 'player_updated', player: { id: self.id, heldPropId: prop.id } });
      break;
    }
    case 'prop_drop': {
      const prop = room.props.get(msg.propId);
      if (!prop || prop.carrierId !== self.id) return;
      prop.carrierId = null;
      prop.x = clamp(msg.x, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      prop.y = clamp(msg.y, 0.25, 25);
      prop.z = clamp(msg.z, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      prop.vx = clamp(msg.vx, -28, 28);
      prop.vy = clamp(msg.vy, -20, 20);
      prop.vz = clamp(msg.vz, -28, 28);
      prop.rx = msg.rx || 0;
      prop.ry = msg.ry || 0;
      prop.rz = msg.rz || 0;
      prop.updatedAt = Date.now();
      self.heldPropId = null;
      broadcastRoom(room, { type: 'prop_updated', prop });
      broadcastRoom(room, { type: 'player_updated', player: { id: self.id, heldPropId: null } });
      break;
    }
    case 'prop_impulse': {
      const prop = room.props.get(msg.propId);
      if (!prop || prop.carrierId) return;
      prop.x = clamp(msg.x, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      prop.y = clamp(msg.y, 0.25, 25);
      prop.z = clamp(msg.z, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      prop.vx = clamp(msg.vx, -26, 26);
      prop.vy = clamp(msg.vy, -18, 18);
      prop.vz = clamp(msg.vz, -26, 26);
      prop.updatedAt = Date.now();
      broadcastRoom(room, { type: 'prop_updated', prop }, self.id);
      break;
    }
    case 'job_start': {
      const def = JOBS.find((j) => j.id === msg.jobId);
      if (!def) return;
      // Remove previous job owned by player
      for (const [jid, j] of room.activeJobs) {
        if (j.ownerId === self.id) room.activeJobs.delete(jid);
      }
      const active: ActiveJob = {
        id: `aj_${crypto.randomBytes(3).toString('hex')}`,
        jobId: def.id,
        ownerId: self.id,
        coopPartnerIds: [],
        step: 0,
        totalSteps: def.targets.length,
        pickup: { x: def.startX, y: 0, z: def.startZ },
        dropoff: { ...def.targets[0] },
        labelKey: def.nameKey,
        reward: def.basePay,
        startedAt: Date.now(),
        shared: Boolean(msg.shared),
      };
      room.activeJobs.set(active.id, active);
      self.jobId = def.id;
      broadcastRoom(room, { type: 'job_updated', activeJobs: Array.from(room.activeJobs.values()) });
      broadcastRoom(room, { type: 'player_updated', player: { id: self.id, jobId: def.id } });
      if (active.shared) {
        pushSystemMsg(room, `${self.nickname} opened a Co-op ${def.id.replace('_', ' ')} mission!`);
      }
      break;
    }
    case 'job_join': {
      const job = room.activeJobs.get(msg.activeJobId);
      if (!job || !job.shared) return;
      if (job.ownerId === self.id || job.coopPartnerIds.includes(self.id)) return;
      if (job.coopPartnerIds.length >= 3) return;
      job.coopPartnerIds.push(self.id);
      self.jobId = job.jobId;
      broadcastRoom(room, { type: 'job_updated', activeJobs: Array.from(room.activeJobs.values()) });
      pushSystemMsg(room, `${self.nickname} joined the Co-op mission!`);
      break;
    }
    case 'job_progress': {
      const job = room.activeJobs.get(msg.activeJobId);
      if (!job) return;
      const isParticipant = job.ownerId === self.id || job.coopPartnerIds.includes(self.id);
      if (!isParticipant) return;
      const def = JOBS.find((j) => j.id === job.jobId);
      if (!def) return;

      // Server distance check to target
      const dx = msg.x - job.dropoff.x;
      const dz = msg.z - job.dropoff.z;
      if (Math.hypot(dx, dz) > 14) return;

      job.step += 1;
      if (job.step >= job.totalSteps) {
        // Complete job & pay all participants!
        const allIds = [job.ownerId, ...job.coopPartnerIds];
        const hasCoop = job.coopPartnerIds.length > 0;
        const pay = def.basePay + (hasCoop ? def.coopBonus : 0);
        for (const pid of allIds) {
          const c = clients.get(pid);
          const pr = c?.token ? store.profiles[c.token] : undefined;
          if (pr) {
            addBankEntry(pr, pay, hasCoop ? `Co-op ${def.id}` : `Job ${def.id}`);
            pr.xp += def.xp;
            pr.level = 1 + Math.floor(pr.xp / 200);
            pr.jobStats[def.id] = (pr.jobStats[def.id] ?? 0) + 1;
            scheduleSave();
            send(c, { type: 'profile_updated', profile: pr });
            send(c, { type: 'toast', text: `+$${pay} (${def.id.replace('_', ' ')})`, tone: 'success' });
          }
          const rp = room.players.get(pid);
          if (rp) rp.jobId = null;
        }
        room.activeJobs.delete(job.id);
        pushSystemMsg(room, `${self.nickname} completed ${def.id.replace('_', ' ')} (+$${pay})!`);
      } else {
        job.dropoff = { ...def.targets[job.step % def.targets.length] };
        send(conn, { type: 'toast', text: `Checkpoint ${job.step}/${job.totalSteps}!`, tone: 'info' });
      }
      broadcastRoom(room, { type: 'job_updated', activeJobs: Array.from(room.activeJobs.values()) });
      break;
    }
    case 'job_cancel': {
      const job = room.activeJobs.get(msg.activeJobId);
      if (job && job.ownerId === self.id) {
        room.activeJobs.delete(job.id);
        self.jobId = null;
        broadcastRoom(room, { type: 'job_updated', activeJobs: Array.from(room.activeJobs.values()) });
      }
      break;
    }
    case 'chat_send': {
      const text = safeText(msg.text, 220);
      if (!text) return;
      const chat: ChatMessage = {
        id: crypto.randomUUID().slice(0, 8),
        fromId: self.id,
        fromName: self.nickname,
        toId: msg.toId,
        text,
        at: Date.now(),
      };
      if (msg.toId) {
        send(conn, { type: 'chat_message', message: chat });
        const target = clients.get(msg.toId);
        send(target, { type: 'chat_message', message: chat });
      } else {
        room.messages.push(chat);
        if (room.messages.length > 60) room.messages.shift();
        broadcastRoom(room, { type: 'chat_message', message: chat });
      }
      break;
    }
    case 'weather_set': {
      room.weather = msg.weather === 'rain' ? 'rain' : 'clear';
      broadcastRoom(room, { type: 'room_state', room: { id: room.id, weather: room.weather } });
      break;
    }
    case 'time_set': {
      room.timeOfDay = ((Number(msg.timeOfDay) % 24) + 24) % 24;
      broadcastRoom(room, { type: 'room_state', room: { id: room.id, timeOfDay: room.timeOfDay } });
      break;
    }
    case 'activity_start': {
      const allowed: ActivityType[] = ['none', 'race', 'football', 'basketball', 'hide_seek', 'dance_comp'];
      if (!allowed.includes(msg.activity)) return;
      room.activity = {
        type: msg.activity,
        endsAt: msg.activity === 'none' ? 0 : Date.now() + 90_000,
        data: { starter: self.nickname, seekerId: msg.activity === 'hide_seek' ? self.id : undefined },
      };
      broadcastRoom(room, { type: 'activity_updated', activity: room.activity, scores: room.scores });
      pushSystemMsg(room, `${self.nickname} started ${msg.activity.replace('_', ' ')}!`);
      break;
    }
    case 'activity_score': {
      if (msg.kind === 'football_red') {
        room.scores.footballRed += 1;
        pushSystemMsg(room, `GOAL! Red team scores (${room.scores.footballRed} - ${room.scores.footballBlue})`);
      } else if (msg.kind === 'football_blue') {
        room.scores.footballBlue += 1;
        pushSystemMsg(room, `GOAL! Blue team scores (${room.scores.footballRed} - ${room.scores.footballBlue})`);
      } else if (msg.kind === 'basketball') {
        room.scores.basketball += 2;
        addBankEntry(profile, 25, 'Basketball Hoops');
        scheduleSave();
        send(conn, { type: 'profile_updated', profile });
      } else if (msg.kind === 'race_win') {
        addBankEntry(profile, 350, 'City Race Winner');
        profile.xp += 80;
        profile.level = 1 + Math.floor(profile.xp / 200);
        scheduleSave();
        send(conn, { type: 'profile_updated', profile });
        pushSystemMsg(room, `${self.nickname} won the street race (+$350)!`);
      }
      broadcastRoom(room, { type: 'activity_updated', activity: room.activity, scores: room.scores });
      break;
    }
    case 'rtc_signal': {
      const target = clients.get(msg.targetId);
      if (target && target.roomId === room.id) {
        send(target, { type: 'rtc_signal', fromId: self.id, signal: msg.signal });
      }
      break;
    }
    case 'voice_status': {
      self.speaking = Boolean(msg.speaking);
      broadcastRoom(room, { type: 'player_updated', player: { id: self.id, speaking: self.speaking } }, self.id);
      break;
    }
  }
}

function joinRoomInternal(conn: ClientConn, profile: PlayerProfile, room: Room) {
  conn.roomId = room.id;
  const slotIdx = room.players.size;
  const color = PLAYER_COLORS[slotIdx % PLAYER_COLORS.length];
  const angle = (slotIdx / Math.max(1, room.maxPlayers)) * Math.PI * 2;
  const player: PlayerNetState = {
    id: conn.playerId,
    accountId: profile.accountId,
    nickname: profile.nickname,
    color,
    x: Math.cos(angle) * 4,
    y: 0,
    z: 6 + Math.sin(angle) * 4,
    yaw: Math.PI,
    pitch: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    state: 'idle',
    emote: '',
    emoteAt: 0,
    vehicleId: null,
    seatIndex: 0,
    heldPropId: null,
    customization: profile.customization,
    jobId: null,
    ready: true,
    connected: true,
    speaking: false,
    ragdollSpin: 0,
  };
  room.players.set(player.id, player);
  send(conn, { type: 'room_joined', room: snapshotRoom(room), selfId: player.id });
  broadcastRoom(room, { type: 'player_joined', player }, player.id);
  pushSystemMsg(room, `${player.nickname} joined the room`);
}

startServer().catch((err) => {
  console.error('Failed to start CRAZY LIFE server:', err);
  process.exit(1);
});
