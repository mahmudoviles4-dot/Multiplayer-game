import React, { useEffect, useRef, useState } from 'react';
import {
  Backpack,
  Car,
  Check,
  Copy,
  Globe,
  Link2,
  LogOut,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCw,
  Settings,
  ShoppingBag,
  SkipForward,
  User,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { CrazyLifeEngine, HudSnapshot } from './game/gameEngine';
import { ConnStatus, net } from './game/netClient';
import { voiceChat } from './game/voiceChat';
import { audio } from './game/audioEngine';
import { RADIO_STATIONS, radio, RadioState } from './game/radioEngine';
import {
  ActiveJob,
  ActivityType,
  ChatMessage,
  GameSettings,
  PlayerCustomization,
  PlayerNetState,
  PlayerProfile,
  RoomSnapshot,
  RoomSummary,
  ServerMessage,
  VehicleState,
  VehicleType,
  PropState,
} from './shared/types';
import {
  APARTMENT_RENT_COST,
  CITY_LANDMARKS,
  DEFAULT_CUSTOMIZATION,
  JOBS,
  MAX_ROOM_PLAYERS,
  SHOP_ITEMS,
  VEHICLE_CATALOG,
} from './shared/constants';
import { t } from './shared/i18n';
import { MobileControls } from './components/MobileControls';
import { Smartphone } from './components/Smartphone';
import { EmoteWheel } from './components/EmoteWheel';
import { CharacterCustomizer } from './components/CharacterCustomizer';

const TOKEN_KEY = 'crazy_life_token_v1';
const SETTINGS_KEY = 'crazy_life_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  language: 'en',
  graphics: 'HIGH',
  sensitivity: 1.0,
  gyroscope: false,
  soundEnabled: true,
  voiceEnabled: false,
  invertY: false,
  buttonOpacity: 0.92,
  controlScale: 1.0,
  customButtons: {},
};

const EMPTY_HUD: HudSnapshot = {
  speedKmh: 0,
  inVehicle: null,
  nearVehicle: null,
  nearProp: null,
  heldProp: null,
  nearLandmark: null,
  activeJob: null,
  jobDist: null,
  raceCheckpoint: 0,
  playerPos: { x: 0, z: 8, yaw: Math.PI },
  fpsMode: 'first',
  ragdolling: false,
  crouching: false,
  sprinting: false,
  contextLost: false,
  vehicleHealth: 100,
  vehicleWrecked: false,
  sirenOn: false,
};

type Screen = 'menu' | 'create' | 'join' | 'lobby' | 'customize' | 'playing';
type PhoneApp = 'home' | 'map' | 'jobs' | 'police' | 'messages' | 'friends' | 'bank' | 'garage' | 'shop' | 'radio' | 'settings';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CrazyLifeEngine | null>(null);

  const [loadPct, setLoadPct] = useState(0);
  const [worldReady, setWorldReady] = useState(false);

  const [settings, setSettings] = useState<GameSettings>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  const [screen, setScreen] = useState<Screen>('menu');
  const [connStatus, setConnStatus] = useState<ConnStatus>('connecting');
  const [pingMs, setPingMs] = useState(0);
  const [connError, setConnError] = useState<string | null>(null);

  const [profile, setProfile] = useState<PlayerProfile>({
    accountId: '',
    token: '',
    nickname: 'Player',
    money: 2500,
    xp: 0,
    level: 1,
    ownedVehicles: ['sedan'],
    ownedItems: [],
    ownedFurniture: [],
    apartmentRented: false,
    apartmentTier: 1,
    customization: DEFAULT_CUSTOMIZATION,
    friends: [],
    jobStats: {},
    bankHistory: [],
    createdAt: Date.now(),
  });
  const [selfId, setSelfId] = useState('');
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [roomsList, setRoomsList] = useState<RoomSummary[]>([]);
  const [hud, setHud] = useState<HudSnapshot>(EMPTY_HUD);

  // Overlays
  const [phoneApp, setPhoneApp] = useState<PhoneApp | null>(null);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [invOpen, setInvOpen] = useState(false);
  const [editingLayout, setEditingLayout] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: string } | null>(null);
  const [radioState, setRadioState] = useState<RadioState>(() => radio.getState());
  const [isSolo, setIsSolo] = useState(false);
  const [gpsTarget, setGpsTarget] = useState<{ x: number; z: number; nameKey: string; color: string } | null>(null);
  const wasInVehicleRef = useRef(false);

  const handleSetGps = (target: { x: number; z: number; nameKey: string; color: string } | null) => {
    setGpsTarget(target);
    engineRef.current?.setGpsTarget(target ? { x: target.x, z: target.z } : null);
    if (target) {
      audio.playClick();
      showToast(`${t(lang, 'gps_active')}: ${t(lang, target.nameKey)}`, 'info');
    }
  };

  const handleTogglePoliceDuty = () => {
    const onDuty = profile.customization.outfit === 'police';
    const nextCust = onDuty
      ? { ...profile.customization, outfit: 'casual' as const, hat: 'none' as const }
      : { ...profile.customization, outfit: 'police' as const, hat: 'cap' as const, shirtColor: '#1d4ed8', pantsColor: '#0f172a' };
    setProfile((prev) => ({ ...prev, customization: nextCust }));
    engineRef.current?.setLocalProfile(profile.nickname, nextCust);
    if (!isSolo) {
      net.send({ type: 'player_customize', customization: nextCust });
    }
    audio.playRadioChirp();
    showToast(onDuty ? t(lang, 'off_duty') : t(lang, 'police_duty'), 'success');
  };

  useEffect(() => {
    return radio.onChange(setRadioState);
  }, []);

  // Auto-play radio when hopping into a vehicle if enabled
  useEffect(() => {
    const inCar = Boolean(hud.inVehicle);
    if (inCar && !wasInVehicleRef.current && radioState.autoPlayInCar && !radioState.playing) {
      radio.play();
    }
    wasInVehicleRef.current = inCar;
  }, [hud.inVehicle, radioState.autoPlayInCar, radioState.playing]);

  // Room form state
  const [roomName, setRoomName] = useState('Crazy City');
  const [isPrivate, setIsPrivate] = useState(false);
  const [joinCode, setJoinCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').toUpperCase();
  });
  const [copiedKey, setCopiedKey] = useState('');

  const lang = settings.language;

  const showToast = (text: string, tone: 'info' | 'success' | 'warn' | 'error' = 'info') => {
    setToast({ text, tone });
    window.setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3200);
  };

  const updateSettings = (next: GameSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    engineRef.current?.updateSettings(next);
  };

  // Mount Three.js engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const eng = new CrazyLifeEngine(mountRef.current, settings, {
      onHud: (s) => setHud(s),
      onLoadProgress: (pct) => setLoadPct(pct),
      onReady: () => setWorldReady(true),
      onSoloEvent: (ev) => {
        if (ev.type === 'job_checkpoint') {
          showToast(`Checkpoint ${ev.step}/${ev.total}!`, 'info');
        } else if (ev.type === 'job_complete') {
          setProfile((prev) => {
            const xp = prev.xp + ev.xp;
            return {
              ...prev,
              money: prev.money + ev.pay,
              xp,
              level: 1 + Math.floor(xp / 200),
              jobStats: { ...prev.jobStats, [ev.jobId]: (prev.jobStats[ev.jobId] ?? 0) + 1 },
              bankHistory: [
                { id: `${Date.now()}`, amount: ev.pay, reason: `Job ${ev.jobId}`, at: Date.now() },
                ...prev.bankHistory.slice(0, 29),
              ],
            };
          });
          setRoom((prev) => (prev ? { ...prev, activeJobs: [] } : prev));
          showToast(`+$${ev.pay} (${ev.jobId.replace('_', ' ')})`, 'success');
        } else if (ev.type === 'activity_score') {
          setRoom((prev) => {
            if (!prev) return prev;
            const scores = { ...prev.scores };
            if (ev.kind === 'football_red') {
              scores.footballRed += 1;
              showToast(`GOAL! ${scores.footballRed} - ${scores.footballBlue}`, 'success');
            } else if (ev.kind === 'football_blue') {
              scores.footballBlue += 1;
              showToast(`GOAL! ${scores.footballRed} - ${scores.footballBlue}`, 'success');
            } else if (ev.kind === 'basketball') {
              scores.basketball += 2;
              setProfile((pr) => ({ ...pr, money: pr.money + 25 }));
              showToast('+$25 Basket!', 'success');
            } else if (ev.kind === 'race_win') {
              setProfile((pr) => ({ ...pr, money: pr.money + 350, xp: pr.xp + 80 }));
              showToast('+$350 Race Win!', 'success');
            }
            return { ...prev, scores };
          });
        }
      },
    });
    engineRef.current = eng;
    return () => {
      eng.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync engine mode whenever screen changes
  useEffect(() => {
    const eng = engineRef.current;
    if (!eng) return;
    if (screen === 'playing') eng.setMode('playing');
    else if (screen === 'customize') eng.setMode('customize');
    else eng.setMode('menu');
  }, [screen]);

  // Connect real WebSocket multiplayer backend
  useEffect(() => {
    const savedToken = (() => {
      try {
        return localStorage.getItem(TOKEN_KEY) || undefined;
      } catch {
        return undefined;
      }
    })();

    const offStatus = net.onStatus((status, ping, err) => {
      setConnStatus(status);
      setPingMs(ping);
      if (err) setConnError(err);
      else if (status === 'connected') setConnError(null);
    });

    const offMsg = net.onMessage((msg: ServerMessage) => {
      switch (msg.type) {
        case 'auth_ok':
          setProfile(msg.profile);
          setSelfId(msg.playerId);
          try {
            localStorage.setItem(TOKEN_KEY, msg.profile.token);
          } catch {
            // ignore
          }
          engineRef.current?.setLocalProfile(msg.profile.nickname, msg.profile.customization);
          net.send({ type: 'list_rooms' });
          break;
        case 'rooms_list':
          setRoomsList(msg.rooms);
          break;
        case 'room_joined':
          setIsSolo(false);
          setRoom(msg.room);
          setSelfId(msg.selfId);
          engineRef.current?.loadRoomSnapshot(msg.room, msg.selfId, false);
          setScreen(msg.room.status === 'playing' ? 'playing' : 'lobby');
          break;
        case 'room_left':
          setIsSolo(false);
          setRoom(null);
          voiceChat.disable();
          setVoiceOn(false);
          setScreen('menu');
          break;
        case 'room_error':
          showToast(msg.message, 'error');
          break;
        case 'room_state':
          setRoom((prev) => {
            if (!prev || prev.id !== msg.room.id) return prev;
            const next = { ...prev, ...msg.room };
            engineRef.current?.setRoomEnv(next.timeOfDay, next.weather, next.activity?.type);
            if (msg.room.status === 'playing') setScreen('playing');
            return next;
          });
          break;
        case 'player_joined':
          setRoom((prev) => {
            if (!prev) return prev;
            if (prev.players.some((p) => p.id === msg.player.id)) return prev;
            return { ...prev, players: [...prev.players, msg.player] };
          });
          engineRef.current?.addRemotePlayer(msg.player);
          if (voiceChat.isEnabled()) voiceChat.callPeer(msg.player.id);
          break;
        case 'player_left':
          setRoom((prev) => (prev ? { ...prev, players: prev.players.filter((p) => p.id !== msg.playerId) } : prev));
          engineRef.current?.removeRemotePlayer(msg.playerId);
          break;
        case 'player_updated':
          setRoom((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              players: prev.players.map((p) => (p.id === msg.player.id ? ({ ...p, ...msg.player } as PlayerNetState) : p)),
            };
          });
          engineRef.current?.updateRemotePlayer(msg.player);
          break;
        case 'vehicle_added':
          setRoom((prev) => (prev ? { ...prev, vehicles: [...prev.vehicles, msg.vehicle] } : prev));
          engineRef.current?.addVehicle(msg.vehicle);
          break;
        case 'vehicle_updated':
          engineRef.current?.updateVehicle(msg.vehicle);
          break;
        case 'prop_updated':
          engineRef.current?.updateProp(msg.prop);
          break;
        case 'job_updated':
          setRoom((prev) => (prev ? { ...prev, activeJobs: msg.activeJobs } : prev));
          engineRef.current?.syncActiveJobs(msg.activeJobs);
          break;
        case 'chat_message':
          setRoom((prev) => (prev ? { ...prev, messages: [...prev.messages.slice(-49), msg.message] } : prev));
          break;
        case 'profile_updated':
          setProfile(msg.profile);
          engineRef.current?.setLocalProfile(msg.profile.nickname, msg.profile.customization);
          break;
        case 'toast':
          if (msg.tone === 'success') audio.playCash();
          showToast(msg.text, msg.tone);
          break;
        case 'activity_updated':
          setRoom((prev) => (prev ? { ...prev, activity: msg.activity, scores: msg.scores } : prev));
          engineRef.current?.setRoomEnv(undefined, undefined, msg.activity.type);
          break;
        case 'rtc_signal':
          voiceChat.handleSignal(msg.fromId, msg.signal);
          break;
      }
    });

    net.connect({ token: savedToken, nickname: 'Player', customization: DEFAULT_CUSTOMIZATION });

    return () => {
      offStatus();
      offMsg();
      voiceChat.disable();
      net.disconnect();
    };
  }, []);

  const handleToggleVoice = async () => {
    if (voiceOn) {
      voiceChat.disable();
      setVoiceOn(false);
    } else {
      const peerIds = room?.players.filter((p) => p.id !== selfId).map((p) => p.id) ?? [];
      const ok = await voiceChat.enable(peerIds);
      setVoiceOn(ok);
      if (!ok) showToast('Microphone permission denied', 'warn');
    }
  };

  const handleQuickPlay = () => {
    audio.unlock();
    audio.playClick();
    if (connStatus !== 'connected') {
      showToast(t(lang, 'server_error'), 'error');
      return;
    }
    if (joinCode.length === 6) {
      net.send({ type: 'join_room', roomId: joinCode });
      return;
    }
    const open = roomsList.find((r) => !r.isPrivate && r.playerCount < r.maxPlayers);
    if (open) {
      net.send({ type: 'join_room', roomId: open.id });
    } else {
      net.send({ type: 'create_room', name: `${profile.nickname}'s City`, isPrivate: false, maxPlayers: MAX_ROOM_PLAYERS });
    }
  };

  const handleSoloPlay = () => {
    audio.unlock();
    audio.playClick();
    const soloId = 'solo_self';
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
    const vehicles: VehicleState[] = spawns.map((s, idx) => {
      const spec = VEHICLE_CATALOG.find((v) => v.type === s.type) ?? VEHICLE_CATALOG[0];
      return {
        id: `veh_solo_${idx + 1}`,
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
    const propDefs: Array<[PropState['kind'], number, number, number?]> = [
      ['football', 0, -58, 0.35],
      ['basketball', -22, -57, 0.35],
      ['cart', 38, -28, 0.5],
      ['cart', 44, -28, 0.5],
      ['box', 6, 4, 0.45],
      ['box', 8, 4, 0.45],
      ['pizza', 39, 6, 0.45],
      ['cone', -6, 12, 0.4],
      ['cone', 78, 36, 0.4],
      ['crate', 76, 40, 0.55],
      ['barrier', 84, 30, 0.5],
    ];
    const props: PropState[] = propDefs.map(([kind, x, z, y = 0.5], idx) => ({
      id: `prop_solo_${idx + 1}`,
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
    }));
    const soloPlayer: PlayerNetState = {
      id: soloId,
      accountId: profile.accountId || 'solo_account',
      nickname: profile.nickname,
      color: '#f59e0b',
      x: 0,
      y: 0,
      z: 8,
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
    const soloRoom: RoomSnapshot = {
      id: 'SOLO',
      name: t(lang, 'solo_mode'),
      hostId: soloId,
      isPrivate: true,
      maxPlayers: 1,
      status: 'playing',
      timeOfDay: 11.5,
      weather: 'clear',
      players: [soloPlayer],
      vehicles,
      props,
      activeJobs: [],
      messages: [
        {
          id: 'solo_welcome',
          fromId: 'system',
          fromName: 'CITY',
          text: t(lang, 'solo_mode'),
          at: Date.now(),
          system: true,
        },
      ],
      scores: { footballRed: 0, footballBlue: 0, basketball: 0 },
      activity: { type: 'none', endsAt: 0, data: {} },
    };
    setIsSolo(true);
    setSelfId(soloId);
    setRoom(soloRoom);
    engineRef.current?.loadRoomSnapshot(soloRoom, soloId, true);
    setScreen('playing');
  };

  const handleSoloAction = (
    action:
      | { type: 'job_start'; jobId: string }
      | { type: 'job_cancel'; activeJobId: string }
      | { type: 'vehicle_spawn'; vehicleType: string }
      | { type: 'shop_buy'; itemType: 'vehicle' | 'item' | 'furniture' | 'apartment'; itemId: string }
      | { type: 'equip'; category: 'hat' | 'glasses' | 'accessory' | 'outfit'; value: string }
      | { type: 'chat'; text: string }
      | { type: 'weather'; weather: 'clear' | 'rain' }
      | { type: 'time'; timeOfDay: number }
  ) => {
    if (action.type === 'job_start') {
      const def = JOBS.find((j) => j.id === action.jobId);
      if (!def) return;
      const aj: ActiveJob = {
        id: `solo_job_${Date.now()}`,
        jobId: def.id,
        ownerId: selfId,
        coopPartnerIds: [],
        step: 0,
        totalSteps: def.targets.length,
        pickup: { x: def.startX, y: 0, z: def.startZ },
        dropoff: { ...def.targets[0] },
        labelKey: def.nameKey,
        reward: def.basePay,
        startedAt: Date.now(),
        shared: false,
      };
      setRoom((prev) => (prev ? { ...prev, activeJobs: [aj] } : prev));
      engineRef.current?.syncActiveJobs([aj]);
      showToast(t(lang, def.nameKey), 'info');
    } else if (action.type === 'job_cancel') {
      setRoom((prev) => (prev ? { ...prev, activeJobs: [] } : prev));
      engineRef.current?.syncActiveJobs([]);
    } else if (action.type === 'vehicle_spawn') {
      engineRef.current?.spawnSoloVehicle(action.vehicleType as VehicleType);
      showToast('Vehicle delivered!', 'success');
    } else if (action.type === 'weather') {
      setRoom((prev) => (prev ? { ...prev, weather: action.weather } : prev));
      engineRef.current?.setRoomEnv(undefined, action.weather);
    } else if (action.type === 'time') {
      setRoom((prev) => (prev ? { ...prev, timeOfDay: action.timeOfDay } : prev));
      engineRef.current?.setRoomEnv(action.timeOfDay);
    } else if (action.type === 'chat') {
      const msg: ChatMessage = {
        id: `msg_${Date.now()}`,
        fromId: selfId,
        fromName: profile.nickname,
        text: action.text,
        at: Date.now(),
      };
      setRoom((prev) => (prev ? { ...prev, messages: [...prev.messages.slice(-49), msg] } : prev));
    } else if (action.type === 'equip') {
      const next = { ...profile.customization, [action.category]: action.value };
      setProfile((p) => ({ ...p, customization: next }));
      engineRef.current?.setLocalProfile(profile.nickname, next);
    } else if (action.type === 'shop_buy') {
      if (action.itemType === 'apartment') {
        if (profile.apartmentRented || profile.money < APARTMENT_RENT_COST) {
          showToast(profile.apartmentRented ? 'Apartment already rented' : 'Not enough money', 'error');
          return;
        }
        setProfile((p) => ({
          ...p,
          money: p.money - APARTMENT_RENT_COST,
          apartmentRented: true,
          bankHistory: [{ id: `${Date.now()}`, amount: -APARTMENT_RENT_COST, reason: 'Apartment Rent', at: Date.now() }, ...p.bankHistory.slice(0, 29)],
        }));
        showToast('Apartment rented!', 'success');
      } else if (action.itemType === 'vehicle') {
        const spec = VEHICLE_CATALOG.find((v) => v.type === action.itemId);
        if (!spec || profile.ownedVehicles.includes(spec.type) || profile.money < spec.price) {
          showToast('Not enough money', 'error');
          return;
        }
        setProfile((p) => ({
          ...p,
          money: p.money - spec.price,
          ownedVehicles: [...p.ownedVehicles, spec.type],
          bankHistory: [{ id: `${Date.now()}`, amount: -spec.price, reason: `Bought ${spec.label}`, at: Date.now() }, ...p.bankHistory.slice(0, 29)],
        }));
        showToast(`Bought ${spec.label}!`, 'success');
      } else {
        const item = SHOP_ITEMS.find((i) => i.id === action.itemId);
        if (!item || profile.money < item.price) {
          showToast('Not enough money', 'error');
          return;
        }
        setProfile((p) => ({
          ...p,
          money: p.money - item.price,
          ownedItems: action.itemType === 'item' ? [...p.ownedItems, item.id] : p.ownedItems,
          ownedFurniture: action.itemType === 'furniture' ? [...p.ownedFurniture, item.id] : p.ownedFurniture,
          bankHistory: [{ id: `${Date.now()}`, amount: -item.price, reason: `Bought ${item.label}`, at: Date.now() }, ...p.bankHistory.slice(0, 29)],
        }));
        showToast(`Bought ${item.label}!`, 'success');
      }
    }
  };

  const copyText = (text: string, key: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  };

  const selfPlayer = room?.players.find((p) => p.id === selfId);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950 text-slate-100">
      {/* Isolated Full-Viewport WebGL Mount */}
      <div ref={mountRef} className="absolute inset-0 z-0" />

      {/* Portrait Mobile Orientation Prompt */}
      <div className="portrait-warning hidden fixed inset-0 z-[100] bg-slate-950/95 flex-col items-center justify-center p-6 text-center gap-4">
        <RotateCw className="w-14 h-14 text-amber-400" />
        <div className="font-display text-3xl font-bold text-white">CRAZY LIFE</div>
        <p className="text-sm text-slate-300 max-w-xs">{t(lang, 'rotate_device')}</p>
      </div>

      {/* Loading Progress Overlay while real GLB models load */}
      {!worldReady && (
        <div className="fixed inset-0 z-[90] bg-slate-950 flex flex-col items-center justify-center gap-4">
          <div className="font-display text-5xl font-extrabold tracking-wider text-amber-400">CRAZY LIFE</div>
          <div className="text-xs text-slate-300">{t(lang, 'loading_models')}</div>
          <div className="w-64 h-2 rounded-full bg-slate-800 overflow-hidden">
            <div className="h-full bg-amber-400 transition-all duration-150" style={{ width: `${loadPct}%` }} />
          </div>
          <div className="font-mono-num text-xs text-slate-400">{loadPct}%</div>
        </div>
      )}

      {/* Server Error Banner (Real connection status only; hidden in Solo mode) */}
      {connStatus !== 'connected' && worldReady && !isSolo && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[80] hud-panel border-rose-500/70 rounded-xl px-4 py-2 flex items-center gap-3 text-xs">
          <WifiOff className="w-4 h-4 text-rose-400" />
          <span className="text-rose-200 font-semibold">{connError || t(lang, 'connecting')}</span>
          <button
            onClick={() => net.connect({ token: profile.token || undefined, nickname: profile.nickname, customization: profile.customization })}
            className="px-2.5 py-1 rounded bg-rose-500 text-white font-bold"
          >
            {t(lang, 'retry')}
          </button>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          key={toast.text}
          className={`hud-slide-down fixed top-14 left-1/2 -translate-x-1/2 z-[75] px-4 py-2 rounded-xl text-xs font-bold shadow-lg border ${
            toast.tone === 'success'
              ? 'bg-emerald-600/95 border-emerald-400 text-white'
              : toast.tone === 'error'
              ? 'bg-rose-600/95 border-rose-400 text-white'
              : toast.tone === 'warn'
              ? 'bg-amber-600/95 border-amber-400 text-white'
              : 'bg-slate-900/95 border-slate-600 text-slate-100'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* MAIN MENU over live 3D City & Character */}
      {worldReady && screen === 'menu' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-5">
          {/* Top bar */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="font-display text-5xl sm:text-6xl font-extrabold leading-none tracking-wide text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.8)]">
                CRAZY <span className="text-amber-400">LIFE</span>
              </h1>
              <div className="mt-1 flex items-center gap-2 text-xs text-slate-200/90 drop-shadow">
                <span className="font-semibold">{profile.nickname}</span>
                <span>·</span>
                <span className="font-mono-num text-emerald-300 font-bold">${profile.money.toLocaleString()}</span>
                <span>·</span>
                <span className="font-mono-num">Lv. {profile.level}</span>
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <div className="hud-panel rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] font-semibold">
                {connStatus === 'connected' ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="font-mono-num text-slate-200">{pingMs}ms</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-rose-400" />
                    <span className="text-rose-300">{t(lang, 'offline')}</span>
                  </>
                )}
              </div>
              <button
                onClick={() => updateSettings({ ...settings, language: lang === 'en' ? 'uz' : 'en' })}
                className="hud-panel hover:border-amber-400 rounded-lg px-3 py-1.5 text-xs font-bold flex items-center gap-1.5"
              >
                <Globe className="w-3.5 h-3.5 text-amber-400" />
                <span>{lang.toUpperCase()}</span>
              </button>
            </div>
          </div>

          {/* Left action column (center stays open for live 3D hero character!) */}
          <div className="pointer-events-auto flex items-end justify-between gap-4">
            <div className="flex flex-col gap-2 w-64">
              <div className="grid grid-cols-5 gap-2">
                <button
                  onClick={handleQuickPlay}
                  className="col-span-3 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-2xl font-extrabold tracking-wide flex items-center justify-center gap-2 shadow-lg"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>{t(lang, 'play')}</span>
                </button>
                <button
                  onClick={handleSoloPlay}
                  className="col-span-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-xl font-extrabold tracking-wide flex items-center justify-center gap-1 shadow-lg"
                >
                  <User className="w-4 h-4" />
                  <span>{t(lang, 'solo_play')}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    audio.unlock();
                    setScreen('create');
                  }}
                  className="hud-btn py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t(lang, 'create_room')}</span>
                </button>
                <button
                  onClick={() => {
                    audio.unlock();
                    net.send({ type: 'list_rooms' });
                    setScreen('join');
                  }}
                  className="hud-btn py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Users className="w-3.5 h-3.5 text-sky-400" />
                  <span>{t(lang, 'join_room')}</span>
                </button>
              </div>
            </div>

            {/* Bottom horizontal quick menu */}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                onClick={() => setScreen('customize')}
                className="hud-btn px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <User className="w-4 h-4 text-amber-400" />
                <span>{t(lang, 'character')}</span>
              </button>
              <button
                onClick={() => setPhoneApp('garage')}
                className="hud-btn px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <Car className="w-4 h-4 text-rose-400" />
                <span>{t(lang, 'garage')}</span>
              </button>
              <button
                onClick={() => setPhoneApp('shop')}
                className="hud-btn px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <ShoppingBag className="w-4 h-4 text-violet-400" />
                <span>{t(lang, 'shop')}</span>
              </button>
              <button
                onClick={() => setPhoneApp('friends')}
                className="hud-btn px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <Users className="w-4 h-4 text-emerald-400" />
                <span>{t(lang, 'friends')}</span>
              </button>
              <button
                onClick={() => setPhoneApp('settings')}
                className="hud-btn px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <Settings className="w-4 h-4 text-slate-300" />
                <span>{t(lang, 'settings')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE ROOM MODAL */}
      {screen === 'create' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md hud-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold">{t(lang, 'create_room')}</h2>
              <button onClick={() => setScreen('menu')} className="p-1.5 rounded-lg hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400">{t(lang, 'room_name')}</label>
              <input
                value={roomName}
                maxLength={28}
                onChange={(e) => setRoomName(e.target.value)}
                className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">{isPrivate ? t(lang, 'private_room') : t(lang, 'public_room')}</span>
              <button
                onClick={() => setIsPrivate(!isPrivate)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold ${isPrivate ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-200'}`}
              >
                {isPrivate ? t(lang, 'private_room') : t(lang, 'public_room')}
              </button>
            </div>
            <button
              onClick={() => net.send({ type: 'create_room', name: roomName, isPrivate, maxPlayers: MAX_ROOM_PLAYERS })}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
            >
              {t(lang, 'create_room')} (4–8 {t(lang, 'players')})
            </button>
          </div>
        </div>
      )}

      {/* JOIN ROOM MODAL */}
      {screen === 'join' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-lg hud-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold">{t(lang, 'join_room')}</h2>
              <button onClick={() => setScreen('menu')} className="p-1.5 rounded-lg hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                placeholder={t(lang, 'enter_room_id')}
                className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 font-mono-num text-sm uppercase tracking-widest text-white"
              />
              <button
                onClick={() => joinCode && net.send({ type: 'join_room', roomId: joinCode })}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
              >
                {t(lang, 'join_room')}
              </button>
              <button
                onClick={() => net.send({ type: 'list_rooms' })}
                className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700"
                title="Refresh"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-[200px] overflow-y-auto scroll-thin">
              <div className="text-xs font-semibold text-slate-400">{t(lang, 'open_rooms')}</div>
              {roomsList.length === 0 ? (
                <div className="text-xs text-slate-500 py-6 text-center">{t(lang, 'no_rooms')}</div>
              ) : (
                roomsList.map((r) => (
                  <div key={r.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <div>
                      <div className="text-sm font-bold text-white">{r.name}</div>
                      <div className="text-[11px] text-slate-400 font-mono-num">
                        {r.id} · {r.playerCount}/{r.maxPlayers} · {r.hostName}
                      </div>
                    </div>
                    <button
                      onClick={() => net.send({ type: 'join_room', roomId: r.id })}
                      className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold"
                    >
                      {t(lang, 'join_room')}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 8-SLOT MULTIPLAYER LOBBY */}
      {screen === 'lobby' && room && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-2xl hud-panel rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-3xl font-bold text-white">{room.name}</h2>
                <div className="text-xs text-slate-300 flex items-center gap-2 mt-0.5">
                  <span>{room.isPrivate ? t(lang, 'private_room') : t(lang, 'public_room')}</span>
                  <span>·</span>
                  <span className="font-mono-num text-amber-400 font-bold">{room.id}</span>
                  <span>·</span>
                  <span className="font-mono-num">
                    {room.players.length}/{room.maxPlayers} {t(lang, 'players')}
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => copyText(room.id, 'id')}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1"
                >
                  {copiedKey === 'id' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'id' ? t(lang, 'copied') : t(lang, 'room_id')}</span>
                </button>
                <button
                  onClick={() => copyText(`${window.location.origin}/?room=${room.id}`, 'link')}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1"
                >
                  {copiedKey === 'link' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>{copiedKey === 'link' ? t(lang, 'copied') : t(lang, 'invite_link')}</span>
                </button>
              </div>
            </div>

            {/* 8 Real Player Slots */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Array.from({ length: MAX_ROOM_PLAYERS }).map((_, i) => {
                const p = room.players[i];
                if (!p) {
                  return (
                    <div key={i} className="p-3 rounded-xl border border-dashed border-slate-700 bg-slate-900/40 text-center text-xs text-slate-500">
                      {t(lang, 'waiting_slot')}
                    </div>
                  );
                }
                return (
                  <div key={p.id} className="p-3 rounded-xl bg-slate-900 border border-slate-700 flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white truncate">{p.nickname}</span>
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {p.id === room.hostId ? t(lang, 'host') : p.ready ? t(lang, 'ready') : t(lang, 'not_ready')}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                onClick={() => net.send({ type: 'leave_room' })}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t(lang, 'leave_room')}</span>
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => net.send({ type: 'toggle_ready', ready: !(selfPlayer?.ready ?? true) })}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold"
                >
                  {selfPlayer?.ready ? t(lang, 'ready') : t(lang, 'not_ready')}
                </button>
                <button
                  onClick={() => net.send({ type: 'start_game' })}
                  className="px-6 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
                >
                  {t(lang, 'start_game')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CHARACTER CUSTOMIZER */}
      {screen === 'customize' && (
        <CharacterCustomizer
          lang={lang}
          nickname={profile.nickname}
          customization={profile.customization}
          engine={engineRef.current}
          onSave={(nickname, customization: PlayerCustomization) => {
            engineRef.current?.setLocalProfile(nickname, customization);
            if (connStatus === 'connected') {
              net.send({ type: 'player_customize', nickname, customization });
            }
            setProfile((p) => ({ ...p, nickname, customization }));
          }}
          onClose={() => setScreen('menu')}
        />
      )}

      {/* PLAYING HUD */}
      {screen === 'playing' && room && (
        <>
          {/* Compact Top HUD Strip */}
          <div className="pointer-events-none fixed top-2.5 left-3 right-3 z-30 flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <div className="hud-panel rounded-xl px-3 py-1.5 flex items-center gap-3 text-xs">
                <span className="font-mono-num font-bold text-emerald-400">${profile.money.toLocaleString()}</span>
                <span className="text-slate-600">·</span>
                <span className="font-semibold text-white">Lv. {profile.level}</span>
                <span className="text-slate-600">·</span>
                <span className="font-mono-num text-amber-300">
                  {isSolo ? t(lang, 'solo_play') : `${room.players.length}/${room.maxPlayers}`}
                </span>
                {!isSolo && (
                  <>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono-num text-slate-300">{pingMs}ms</span>
                  </>
                )}
              </div>

              {hud.activeJob && (
                <div
                  key={hud.activeJob.id}
                  className="hud-panel hud-job-card rounded-xl px-3 py-1.5 text-xs border-amber-400/60 flex flex-col gap-1 min-w-[175px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-amber-400">{t(lang, hud.activeJob.labelKey)}</span>
                    <span className="text-slate-300 font-mono-num">
                      {hud.activeJob.step + 1}/{hud.activeJob.totalSteps}
                    </span>
                    {hud.jobDist !== null && <span className="font-mono-num text-sky-300">{hud.jobDist}m</span>}
                  </div>
                  <div className="w-full h-1 rounded-full bg-slate-800/90 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-300"
                      style={{
                        width: `${Math.max(10, Math.round(((hud.activeJob.step + 1) / Math.max(1, hud.activeJob.totalSteps)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {!hud.activeJob && hud.nearLandmark && (
                <div
                  key={hud.nearLandmark.id}
                  className="hud-panel hud-slide-left rounded-xl px-3 py-1 text-[11px] text-slate-200"
                >
                  <span className="font-bold text-white">{t(lang, hud.nearLandmark.nameKey)}</span>
                  <span className="text-slate-400 ml-1.5">{t(lang, hud.nearLandmark.interactLabelKey)}</span>
                </div>
              )}

              {radioState.playing && (
                <div className="pointer-events-auto hud-panel hud-slide-left rounded-xl px-2.5 py-1 flex items-center gap-2 text-[11px]">
                  <button
                    onClick={() => setPhoneApp('radio')}
                    className="flex items-center gap-1.5 font-semibold text-amber-300 hover:text-amber-200"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span className="font-mono-num">{RADIO_STATIONS[radioState.stationIndex].freq}</span>
                    <span className="text-slate-200">{RADIO_STATIONS[radioState.stationIndex].name}</span>
                  </button>
                  <button
                    onClick={() => radio.nextStation()}
                    className="p-0.5 rounded hover:bg-slate-700 text-slate-300"
                    aria-label="Next radio station"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => radio.pause()}
                    className="p-0.5 rounded hover:bg-slate-700 text-slate-300"
                    aria-label="Mute radio"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Right: tiny live minimap radar + Leave */}
            <div className="pointer-events-auto flex items-start gap-2">
              {room.activity.type !== 'none' && (
                <div className="hud-panel hud-slide-right rounded-xl px-3 py-1.5 text-xs font-bold text-sky-300">
                  {room.activity.type.replace('_', ' ').toUpperCase()}
                  {room.activity.type === 'football' && ` ${room.scores.footballRed}-${room.scores.footballBlue}`}
                  {room.activity.type === 'basketball' && ` ${room.scores.basketball}`}
                </div>
              )}

              {(() => {
                const MAP_HALF = 420;
                const MAP_SPAN = 840;
                const toPct = (v: number) => Math.max(0, Math.min(100, ((v + MAP_HALF) / MAP_SPAN) * 100));
                const pxPct = toPct(hud.playerPos.x);
                const pzPct = toPct(hud.playerPos.z);
                return (
                  <div className="flex flex-col items-end gap-1">
                    <button
                      onClick={() => setPhoneApp('map')}
                      className="hud-minimap-card relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-slate-950/88 border border-slate-600/85 overflow-hidden"
                      title={t(lang, 'app_map')}
                    >
                      {/* East River */}
                      <div
                        className="absolute top-0 bottom-0 bg-sky-500/45 pointer-events-none"
                        style={{ left: `${toPct(323)}%`, width: `${(34 / MAP_SPAN) * 100}%` }}
                      />
                      {/* Highway grid + GPS dashed cyan route line */}
                      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100">
                        {[-340, -220, -120, -68, -21, 21, 68, 120, 220, 340].map((v) => (
                          <React.Fragment key={v}>
                            <line x1={0} y1={toPct(v)} x2={100} y2={toPct(v)} stroke="#94a3b8" strokeOpacity="0.32" strokeWidth={Math.abs(v) >= 220 ? 1.1 : 0.6} />
                            <line x1={toPct(v)} y1={0} x2={toPct(v)} y2={100} stroke="#94a3b8" strokeOpacity="0.32" strokeWidth={Math.abs(v) >= 220 ? 1.1 : 0.6} />
                          </React.Fragment>
                        ))}
                        {gpsTarget && (
                          <line
                            x1={pxPct}
                            y1={pzPct}
                            x2={toPct(gpsTarget.x)}
                            y2={toPct(gpsTarget.z)}
                            stroke="#22d3ee"
                            strokeWidth="1.8"
                            strokeDasharray="3 2"
                          />
                        )}
                      </svg>
                      {CITY_LANDMARKS.map((lm) => (
                        <div
                          key={lm.id}
                          className="absolute w-1.5 h-1.5 rounded-full -translate-x-1/2 -translate-y-1/2"
                          style={{
                            left: `${toPct(lm.x)}%`,
                            top: `${toPct(lm.z)}%`,
                            backgroundColor: lm.color,
                          }}
                        />
                      ))}
                      {gpsTarget && (
                        <div
                          className="absolute w-2.5 h-2.5 rounded-full bg-cyan-400 border border-white -translate-x-1/2 -translate-y-1/2 animate-pulse"
                          style={{ left: `${toPct(gpsTarget.x)}%`, top: `${toPct(gpsTarget.z)}%` }}
                        />
                      )}
                      {hud.activeJob && (
                        <>
                          <div
                            className="hud-radar-ring-amber absolute w-3.5 h-3.5 rounded-full border border-amber-400 pointer-events-none"
                            style={{
                              left: `${toPct(hud.activeJob.dropoff.x)}%`,
                              top: `${toPct(hud.activeJob.dropoff.z)}%`,
                            }}
                          />
                          <div
                            className="absolute w-2 h-2 rounded-full bg-amber-400 -translate-x-1/2 -translate-y-1/2"
                            style={{
                              left: `${toPct(hud.activeJob.dropoff.x)}%`,
                              top: `${toPct(hud.activeJob.dropoff.z)}%`,
                            }}
                          />
                        </>
                      )}
                      <div
                        className="hud-radar-ring absolute w-3.5 h-3.5 rounded-full border border-sky-300/90 pointer-events-none"
                        style={{ left: `${pxPct}%`, top: `${pzPct}%` }}
                      />
                      <div
                        className="absolute w-2.5 h-2.5 rounded-full bg-white border-2 border-amber-400 -translate-x-1/2 -translate-y-1/2"
                        style={{ left: `${pxPct}%`, top: `${pzPct}%` }}
                      />
                    </button>
                    {gpsTarget && (
                      <button
                        onClick={() => handleSetGps(null)}
                        className="px-2 py-0.5 rounded-lg bg-cyan-950/90 border border-cyan-400/50 text-[10px] font-bold text-cyan-200 font-mono-num"
                      >
                        GPS {Math.round(Math.hypot(hud.playerPos.x - gpsTarget.x, hud.playerPos.z - gpsTarget.z))}m ×
                      </button>
                    )}
                  </div>
                );
              })()}

              <button
                onClick={() => {
                  if (isSolo) {
                    setIsSolo(false);
                    setRoom(null);
                    setScreen('menu');
                  } else {
                    net.send({ type: 'leave_room' });
                  }
                }}
                className="hud-btn w-9 h-9 rounded-xl flex items-center justify-center text-slate-300"
                title={t(lang, 'leave_room')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Touch Controls */}
          <MobileControls
            engine={engineRef.current}
            hud={hud}
            settings={settings}
            editingLayout={editingLayout}
            onFinishEdit={() => setEditingLayout(false)}
            onUpdateSettings={updateSettings}
            onOpenPhone={() => setPhoneApp('home')}
            onOpenEmote={() => setEmoteOpen(true)}
            onOpenInventory={() => setInvOpen(true)}
            voiceOn={voiceOn}
            onToggleVoice={handleToggleVoice}
          />
        </>
      )}

      {/* SMARTPHONE (Accessible from Menu OR Gameplay!) */}
      {phoneApp && (
        <Smartphone
          initialApp={phoneApp}
          profile={profile}
          players={room?.players ?? []}
          messages={(room?.messages ?? []) as ChatMessage[]}
          activeJobs={(room?.activeJobs ?? []) as ActiveJob[]}
          settings={settings}
          playerPos={hud.playerPos}
          weather={room?.weather ?? 'clear'}
          timeOfDay={room?.timeOfDay ?? 11.5}
          onClose={() => setPhoneApp(null)}
          onUpdateSettings={updateSettings}
          onTeleport={(x, z) => engineRef.current?.teleportTo(x, z)}
          onEditLayout={() => setEditingLayout(true)}
          onStartActivity={(a: ActivityType) => {
            if (isSolo) {
              setRoom((prev) =>
                prev
                  ? { ...prev, activity: { type: a, endsAt: a === 'none' ? 0 : Date.now() + 90_000, data: {} } }
                  : prev
              );
              engineRef.current?.setRoomEnv(undefined, undefined, a);
            } else {
              net.send({ type: 'activity_start', activity: a });
            }
          }}
          voiceOn={voiceOn}
          onToggleVoice={handleToggleVoice}
          gpsTarget={gpsTarget}
          onSetGps={handleSetGps}
          onTogglePoliceDuty={handleTogglePoliceDuty}
          soloMode={isSolo}
          onSoloAction={handleSoloAction}
        />
      )}

      {/* EMOTE WHEEL (32 Emotes) */}
      {emoteOpen && (
        <EmoteWheel
          lang={lang}
          onSelect={(id) => engineRef.current?.playEmote(id)}
          onClose={() => setEmoteOpen(false)}
        />
      )}

      {/* INVENTORY MODAL */}
      {invOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md hud-panel rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display text-xl font-bold">
                <Backpack className="w-5 h-5 text-sky-400" />
                <span>{t(lang, 'inventory')}</span>
              </div>
              <button onClick={() => setInvOpen(false)} className="p-1 rounded-lg hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 max-h-[240px] overflow-y-auto scroll-thin">
              {profile.ownedItems.length === 0 && profile.ownedFurniture.length === 0 && (
                <div className="col-span-2 text-xs text-slate-400 text-center py-6">
                  Visit the Shop on your phone to buy hats, glasses, outfits, and furniture!
                </div>
              )}
              {profile.ownedItems.map((id) => {
                const it = SHOP_ITEMS.find((s) => s.id === id);
                if (!it) return null;
                return (
                  <button
                    key={id}
                    onClick={() => {
                      const next = { ...profile.customization, [it.category]: it.value };
                      if (isSolo) {
                        setProfile((p) => ({ ...p, customization: next }));
                        engineRef.current?.setLocalProfile(profile.nickname, next);
                      } else {
                        net.send({ type: 'player_customize', customization: next });
                      }
                      setInvOpen(false);
                    }}
                    className="p-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-amber-400 text-left text-xs"
                  >
                    <div className="font-bold text-white">{it.label}</div>
                    <div className="text-[10px] text-amber-400">{t(lang, 'equip')}</div>
                  </button>
                );
              })}
              {profile.ownedFurniture.map((id) => {
                const it = SHOP_ITEMS.find((s) => s.id === id);
                if (!it) return null;
                return (
                  <div key={id} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs">
                    <div className="font-bold text-white">{it.label}</div>
                    <div className="text-[10px] text-emerald-400">{t(lang, 'owned')}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
