import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  Car,
  CloudRain,
  MapPin,
  MessageSquare,
  Navigation,
  Pause,
  Play,
  Radio,
  Send,
  Settings,
  Shield,
  ShoppingBag,
  SkipBack,
  SkipForward,
  Sun,
  Users,
  Volume2,
  Wallet,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ActiveJob,
  ActivityType,
  ChatMessage,
  GameSettings,
  GraphicsQuality,
  PlayerNetState,
  PlayerProfile,
} from '../shared/types';
import {
  APARTMENT_RENT_COST,
  CITY_LANDMARKS,
  JOBS,
  SHOP_ITEMS,
  VEHICLE_CATALOG,
} from '../shared/constants';
import { t } from '../shared/i18n';
import { net } from '../game/netClient';
import { audio } from '../game/audioEngine';
import { RADIO_STATIONS, radio, RadioState } from '../game/radioEngine';

type PhoneApp = 'home' | 'map' | 'jobs' | 'police' | 'messages' | 'friends' | 'bank' | 'garage' | 'shop' | 'radio' | 'settings';

interface Props {
  initialApp?: PhoneApp;
  profile: PlayerProfile;
  players: PlayerNetState[];
  messages: ChatMessage[];
  activeJobs: ActiveJob[];
  settings: GameSettings;
  playerPos: { x: number; z: number };
  weather: 'clear' | 'rain';
  timeOfDay: number;
  onClose: () => void;
  onUpdateSettings: (s: GameSettings) => void;
  onTeleport: (x: number, z: number) => void;
  onEditLayout: () => void;
  onStartActivity: (a: ActivityType) => void;
  voiceOn: boolean;
  onToggleVoice: () => void;
  gpsTarget?: { x: number; z: number; nameKey: string; color: string } | null;
  onSetGps?: (target: { x: number; z: number; nameKey: string; color: string } | null) => void;
  onTogglePoliceDuty?: () => void;
  soloMode?: boolean;
  onSoloAction?: (
    action:
      | { type: 'job_start'; jobId: string }
      | { type: 'job_cancel'; activeJobId: string }
      | { type: 'vehicle_spawn'; vehicleType: string }
      | { type: 'shop_buy'; itemType: 'vehicle' | 'item' | 'furniture' | 'apartment'; itemId: string }
      | { type: 'equip'; category: 'hat' | 'glasses' | 'accessory' | 'outfit'; value: string }
      | { type: 'chat'; text: string }
      | { type: 'weather'; weather: 'clear' | 'rain' }
      | { type: 'time'; timeOfDay: number }
  ) => void;
}

export const Smartphone: React.FC<Props> = ({
  initialApp = 'home',
  profile,
  players,
  messages,
  activeJobs,
  settings,
  playerPos,
  weather,
  onClose,
  onUpdateSettings,
  onTeleport,
  onEditLayout,
  onStartActivity,
  voiceOn,
  onToggleVoice,
  gpsTarget = null,
  onSetGps,
  onTogglePoliceDuty,
  soloMode = false,
  onSoloAction,
}) => {
  const [app, setApp] = useState<PhoneApp>(initialApp);
  const [chatText, setChatText] = useState('');
  const [shopTab, setShopTab] = useState<'hat' | 'glasses' | 'accessory' | 'outfit' | 'furniture'>('hat');
  const [mapZoom, setMapZoom] = useState(1);
  const [mapCat, setMapCat] = useState<'all' | 'service' | 'shop' | 'work' | 'home' | 'fun'>('all');
  const [radioState, setRadioState] = useState<RadioState>(() => radio.getState());
  const [bars, setBars] = useState<number[]>(() => Array.from({ length: 16 }, () => 0.08));
  const lang = settings.language;

  useEffect(() => {
    return radio.onChange(setRadioState);
  }, []);

  useEffect(() => {
    if (app !== 'radio') return;
    let id = 0;
    const loop = () => {
      setBars(radio.getVisualizerBars(16));
      id = window.setTimeout(loop, 80);
    };
    loop();
    return () => window.clearTimeout(id);
  }, [app, radioState.playing]);

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    if (soloMode && onSoloAction) {
      onSoloAction({ type: 'chat', text: trimmed });
    } else {
      net.send({ type: 'chat_send', text: trimmed });
    }
    setChatText('');
  };

  const apps: Array<{ id: PhoneApp; label: string; icon: React.ReactNode; color: string }> = [
    { id: 'map', label: t(lang, 'app_map'), icon: <MapPin className="w-5 h-5" />, color: 'bg-emerald-600' },
    { id: 'police', label: t(lang, 'app_police'), icon: <Shield className="w-5 h-5" />, color: 'bg-blue-700' },
    { id: 'jobs', label: t(lang, 'app_jobs'), icon: <Briefcase className="w-5 h-5" />, color: 'bg-amber-600' },
    { id: 'messages', label: t(lang, 'app_messages'), icon: <MessageSquare className="w-5 h-5" />, color: 'bg-sky-600' },
    { id: 'friends', label: t(lang, 'app_friends'), icon: <Users className="w-5 h-5" />, color: 'bg-indigo-600' },
    { id: 'bank', label: t(lang, 'app_bank'), icon: <Wallet className="w-5 h-5" />, color: 'bg-teal-600' },
    { id: 'garage', label: t(lang, 'app_garage'), icon: <Car className="w-5 h-5" />, color: 'bg-rose-600' },
    { id: 'shop', label: t(lang, 'app_shop'), icon: <ShoppingBag className="w-5 h-5" />, color: 'bg-violet-600' },
    { id: 'radio', label: t(lang, 'app_radio'), icon: <Radio className="w-5 h-5" />, color: 'bg-orange-600' },
    { id: 'settings', label: t(lang, 'app_settings'), icon: <Settings className="w-5 h-5" />, color: 'bg-slate-600' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3">
      <div className="relative w-full max-w-[660px] h-[min(92vh,440px)] bg-slate-950 border-2 border-slate-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Phone Top Status Bar */}
        <div className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            {app !== 'home' && (
              <button
                onClick={() => setApp('home')}
                className="text-xs font-semibold text-amber-400 hover:text-amber-300"
              >
                ← {t(lang, 'back')}
              </button>
            )}
            <span className="font-display text-lg font-bold tracking-wide text-white">
              {app === 'home' ? 'CRAZY PHONE' : apps.find((a) => a.id === app)?.label}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono-num text-xs font-bold text-emerald-400">${profile.money.toLocaleString()}</span>
            <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-800 text-slate-300">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Phone Body */}
        <div className="flex-1 overflow-y-auto scroll-thin p-4">
          {app === 'home' && (
            <div className="space-y-4">
              <div className="grid grid-cols-5 gap-2.5">
                {apps.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setApp(a.id)}
                    className="flex flex-col items-center gap-1.5 p-3 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-800 transition-colors"
                  >
                    <div className={`w-11 h-11 rounded-2xl ${a.color} flex items-center justify-center text-white`}>
                      {a.icon}
                    </div>
                    <span className="text-xs font-semibold text-slate-200">{a.label}</span>
                  </button>
                ))}
              </div>
              <div className="border-t border-slate-800 pt-3">
                <div className="text-xs font-semibold text-slate-400 mb-2">{t(lang, 'activities')}</div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['race', 'start_race'],
                      ['football', 'start_football'],
                      ['basketball', 'start_basketball'],
                      ['hide_seek', 'start_hide_seek'],
                      ['dance_comp', 'start_dance'],
                    ] as Array<[ActivityType, string]>
                  ).map(([act, key]) => (
                    <button
                      key={act}
                      onClick={() => {
                        onStartActivity(act);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-xs font-semibold transition-colors"
                    >
                      {t(lang, key)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {app === 'map' && (() => {
            const MAP_HALF = 420;
            const MAP_SPAN = 840;
            const toPct = (v: number) => Math.max(0, Math.min(100, ((v + MAP_HALF) / MAP_SPAN) * 100));
            const pxPct = toPct(playerPos.x);
            const pzPct = toPct(playerPos.z);
            const filteredLms = CITY_LANDMARKS.filter((lm) => mapCat === 'all' || lm.category === mapCat);
            return (
              <div className="grid grid-cols-1 sm:grid-cols-[1.15fr_0.85fr] gap-3 h-full">
                <div className="flex flex-col gap-2">
                  {/* Map Zoom & GPS Controls */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setMapZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                        title={t(lang, 'zoom_out')}
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono-num text-[11px] font-bold text-slate-300 w-9 text-center">{mapZoom}×</span>
                      <button
                        onClick={() => setMapZoom((z) => Math.min(3, +(z + 0.5).toFixed(1)))}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                        title={t(lang, 'zoom_in')}
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {gpsTarget && (
                      <button
                        onClick={() => onSetGps?.(null)}
                        className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-cyan-300 text-[10px] font-bold"
                      >
                        {t(lang, 'clear_gps')} · {Math.round(Math.hypot(playerPos.x - gpsTarget.x, playerPos.z - gpsTarget.z))}m
                      </button>
                    )}
                  </div>

                  {/* Interactive Zoomable World Map */}
                  <div className="relative bg-slate-900 border border-slate-700 rounded-xl aspect-square max-h-[285px] overflow-auto scroll-thin">
                    <div
                      className="relative origin-top-left transition-transform duration-150"
                      style={{ width: `${mapZoom * 100}%`, height: `${mapZoom * 100}%`, minWidth: '100%', minHeight: '100%' }}
                    >
                      {/* East River */}
                      <div
                        className="absolute top-0 bottom-0 bg-sky-500/40"
                        style={{ left: `${toPct(323)}%`, width: `${(34 / MAP_SPAN) * 100}%` }}
                      />
                      {/* Highway Grid */}
                      <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-45" viewBox="0 0 100 100">
                        {[-340, -220, -120, -68, -21, 21, 68, 120, 220, 340].map((v) => (
                          <React.Fragment key={v}>
                            <line x1={0} y1={toPct(v)} x2={100} y2={toPct(v)} stroke="#94a3b8" strokeWidth={Math.abs(v) >= 220 ? 0.9 : 0.5} />
                            <line x1={toPct(v)} y1={0} x2={toPct(v)} y2={100} stroke="#94a3b8" strokeWidth={Math.abs(v) >= 220 ? 0.9 : 0.5} />
                          </React.Fragment>
                        ))}
                        {/* Dashed Cyan GPS Navigation Route Line */}
                        {gpsTarget && (
                          <line
                            x1={pxPct}
                            y1={pzPct}
                            x2={toPct(gpsTarget.x)}
                            y2={toPct(gpsTarget.z)}
                            stroke="#22d3ee"
                            strokeWidth="1.2"
                            strokeDasharray="2.5 1.8"
                          />
                        )}
                      </svg>
                      {filteredLms.map((lm) => {
                        const isGps = gpsTarget?.x === lm.x && gpsTarget?.z === lm.z;
                        return (
                          <button
                            key={lm.id}
                            onClick={() => onSetGps?.({ x: lm.x, z: lm.z, nameKey: lm.nameKey, color: lm.color })}
                            title={t(lang, lm.nameKey)}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/90 hover:scale-150 transition-transform ${
                              isGps ? 'w-4 h-4 ring-2 ring-cyan-300 animate-pulse z-10' : 'w-2.5 h-2.5'
                            }`}
                            style={{ left: `${toPct(lm.x)}%`, top: `${toPct(lm.z)}%`, backgroundColor: lm.color }}
                          />
                        );
                      })}
                      {/* Remote players */}
                      {players.map((p) => (
                        <div
                          key={p.id}
                          className="absolute -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white ring-1 ring-amber-400"
                          style={{ left: `${toPct(p.x)}%`, top: `${toPct(p.z)}%` }}
                        />
                      ))}
                      {/* Self marker */}
                      <div
                        className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-slate-950 z-20"
                        style={{ left: `${pxPct}%`, top: `${pzPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Location List + Filters */}
                <div className="flex flex-col gap-2 min-h-0">
                  <div className="flex flex-wrap gap-1">
                    {(['all', 'service', 'work', 'shop', 'home', 'fun'] as const).map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setMapCat(cat)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          mapCat === cat ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {cat === 'all' ? t(lang, 'all') : cat}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-1.5 overflow-y-auto scroll-thin max-h-[275px]">
                    {filteredLms.map((lm) => {
                      const dist = Math.round(Math.hypot(playerPos.x - lm.x, playerPos.z - lm.z));
                      return (
                        <div key={lm.id} className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-100 truncate flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: lm.color }} />
                              <span className="truncate">{t(lang, lm.nameKey)}</span>
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono-num">{dist}m</div>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <button
                              onClick={() => onSetGps?.({ x: lm.x, z: lm.z, nameKey: lm.nameKey, color: lm.color })}
                              className="p-1.5 rounded bg-cyan-600/30 hover:bg-cyan-500 text-cyan-200 hover:text-slate-950"
                              title={t(lang, 'set_gps')}
                            >
                              <Navigation className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => {
                                onTeleport(lm.x, lm.z + 8);
                                onClose();
                              }}
                              className="px-2 py-1 rounded bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-[10px] font-bold text-slate-200"
                            >
                              {t(lang, 'fast_travel')}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          {app === 'police' && (() => {
            const onDuty = profile.customization.outfit === 'police';
            const policeFleet = VEHICLE_CATALOG.filter((v) => v.type.startsWith('police'));
            const policeJobs = JOBS.filter((j) => j.id.startsWith('police_'));
            return (
              <div className="space-y-3">
                {/* Police Duty & Radio Header */}
                <div className="p-3 rounded-xl bg-blue-950/70 border border-blue-500/40 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-white flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-blue-400" />
                      <span>{t(lang, 'loc_police')}</span>
                    </div>
                    <div className="text-[11px] text-blue-200/80">{onDuty ? t(lang, 'police_duty') : t(lang, 'off_duty')}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => audio.playRadioChirp()}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold flex items-center gap-1"
                    >
                      <Radio className="w-3.5 h-3.5" />
                      <span>{t(lang, 'police_radio')}</span>
                    </button>
                    <button
                      onClick={() => onTogglePoliceDuty?.()}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                        onDuty ? 'bg-rose-600 text-white' : 'bg-blue-500 hover:bg-blue-400 text-white'
                      }`}
                    >
                      {onDuty ? t(lang, 'off_duty') : t(lang, 'police_uniform')}
                    </button>
                  </div>
                </div>

                {/* Police Vehicle Fleet (5 vehicles) */}
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">Police Fleet</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {policeFleet.map((pv) => (
                      <button
                        key={pv.type}
                        onClick={() => {
                          if (soloMode && onSoloAction) onSoloAction({ type: 'vehicle_spawn', vehicleType: pv.type });
                          else net.send({ type: 'vehicle_spawn', vehicleType: pv.type });
                          onClose();
                        }}
                        className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-blue-700/40 border border-slate-700 text-left text-xs"
                      >
                        <div className="font-bold text-slate-100 truncate">{pv.label}</div>
                        <div className="text-[10px] text-blue-300 font-mono-num">{Math.round(pv.maxSpeed * 3.6)} km/h · {t(lang, 'spawn')}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 10 Interactive Police Missions */}
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">Police Dispatch (10)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {policeJobs.map((job) => (
                      <div key={job.id} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{t(lang, job.nameKey)}</div>
                          <div className="text-[10px] text-slate-400 truncate">{t(lang, job.descKey)}</div>
                        </div>
                        <button
                          onClick={() => {
                            if (soloMode && onSoloAction) onSoloAction({ type: 'job_start', jobId: job.id });
                            else net.send({ type: 'job_start', jobId: job.id, shared: false });
                            onClose();
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-bold shrink-0"
                        >
                          +${job.basePay}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {app === 'jobs' && (
            <div className="space-y-3">
              {activeJobs.length > 0 && (
                <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 space-y-2">
                  {activeJobs.map((aj) => (
                    <div key={aj.id} className="flex items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-amber-300">{t(lang, aj.labelKey)}</span>
                        <span className="text-slate-300 ml-2">
                          {t(lang, 'step')} {aj.step + 1}/{aj.totalSteps}
                        </span>
                      </div>
                      <div className="flex gap-1.5">
                        {aj.shared && (
                          <button
                            onClick={() => {
                              net.send({ type: 'job_join', activeJobId: aj.id });
                              onClose();
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-bold"
                          >
                            {t(lang, 'join_job')}
                          </button>
                        )}
                        <button
                          onClick={() => {
                            if (soloMode && onSoloAction) onSoloAction({ type: 'job_cancel', activeJobId: aj.id });
                            else net.send({ type: 'job_cancel', activeJobId: aj.id });
                          }}
                          className="px-2 py-1 rounded bg-slate-800 text-slate-200"
                        >
                          {t(lang, 'cancel')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {JOBS.map((job) => (
                  <div key={job.id} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-white">{t(lang, job.nameKey)}</div>
                        <div className="text-[11px] text-slate-400 leading-snug">{t(lang, job.descKey)}</div>
                      </div>
                      <div className="font-mono-num text-xs font-bold text-emerald-400 shrink-0">
                        +${job.basePay}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          if (soloMode && onSoloAction) onSoloAction({ type: 'job_start', jobId: job.id });
                          else net.send({ type: 'job_start', jobId: job.id, shared: false });
                          onClose();
                        }}
                        className="flex-1 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                      >
                        {t(lang, 'start_job')}
                      </button>
                      {!soloMode && (
                        <button
                          onClick={() => {
                            net.send({ type: 'job_start', jobId: job.id, shared: true });
                            onClose();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold"
                        >
                          {t(lang, 'start_coop')} (+${job.coopBonus})
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {app === 'messages' && (
            <div className="flex flex-col h-full gap-2">
              <div className="flex-1 overflow-y-auto scroll-thin space-y-1.5 pr-1 max-h-[260px]">
                {messages.length === 0 && (
                  <div className="text-xs text-slate-500 text-center py-8">{t(lang, 'message_placeholder')}</div>
                )}
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`px-3 py-1.5 rounded-lg text-xs ${
                      m.system ? 'bg-slate-900/70 text-amber-300 italic' : 'bg-slate-900 text-slate-100'
                    }`}
                  >
                    {!m.system && <span className="font-bold text-sky-400 mr-1.5">{m.fromName}:</span>}
                    <span>{m.text}</span>
                  </div>
                ))}
              </div>
              <form onSubmit={sendChat} className="flex gap-2">
                <input
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder={t(lang, 'message_placeholder')}
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold flex items-center gap-1 text-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t(lang, 'send')}</span>
                </button>
              </form>
            </div>
          )}

          {app === 'friends' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-400">
                ID: <span className="font-mono-num text-slate-200">{profile.accountId}</span>
              </div>
              <div className="space-y-2">
                {players.map((p) => (
                  <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-800">
                    <div>
                      <div className="text-sm font-semibold text-white">{p.nickname}</div>
                      <div className="text-[11px] text-slate-400">{p.accountId}</div>
                    </div>
                    {p.accountId !== profile.accountId && (
                      <button
                        onClick={() => net.send({ type: 'friend_add', friendAccountId: p.accountId })}
                        className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold"
                      >
                        {profile.friends.includes(p.accountId) ? t(lang, 'friends') : t(lang, 'add_friend')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {app === 'bank' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-[11px] text-slate-400">{t(lang, 'balance')}</div>
                  <div className="font-mono-num text-xl font-bold text-emerald-400">${profile.money.toLocaleString()}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-[11px] text-slate-400">{t(lang, 'level')}</div>
                  <div className="font-mono-num text-xl font-bold text-amber-400">Lv. {profile.level}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-[11px] text-slate-400">XP</div>
                  <div className="font-mono-num text-xl font-bold text-sky-400">{profile.xp}</div>
                </div>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900 border border-slate-800">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-5 h-5 text-sky-400" />
                  <div>
                    <div className="text-sm font-bold text-white">{t(lang, 'loc_apartments')}</div>
                    <div className="text-[11px] text-slate-400 font-mono-num">${APARTMENT_RENT_COST}</div>
                  </div>
                </div>
                {profile.apartmentRented ? (
                  <span className="text-xs font-bold text-emerald-400">{t(lang, 'apartment_owned')}</span>
                ) : (
                  <button
                    onClick={() => {
                      if (soloMode && onSoloAction) onSoloAction({ type: 'shop_buy', itemType: 'apartment', itemId: 'apt_1' });
                      else net.send({ type: 'shop_buy', itemType: 'apartment', itemId: 'apt_1' });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                  >
                    {t(lang, 'rent_apartment')}
                  </button>
                )}
              </div>
              <div className="space-y-1 max-h-[140px] overflow-y-auto scroll-thin">
                {profile.bankHistory.map((h) => (
                  <div key={h.id} className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-900/70 text-xs">
                    <span className="text-slate-300">{h.reason}</span>
                    <span className={`font-mono-num font-bold ${h.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {h.amount >= 0 ? `+${h.amount}` : h.amount}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {app === 'garage' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {VEHICLE_CATALOG.map((v) => {
                const owned = v.price === 0 || profile.ownedVehicles.includes(v.type);
                return (
                  <div key={v.type} className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">{v.label}</div>
                      <div className="text-[11px] text-slate-400 font-mono-num">
                        {Math.round(v.maxSpeed * 3.6)} km/h · {v.seats} seats
                      </div>
                    </div>
                    {owned ? (
                      <button
                        onClick={() => {
                          if (soloMode && onSoloAction) onSoloAction({ type: 'vehicle_spawn', vehicleType: v.type });
                          else net.send({ type: 'vehicle_spawn', vehicleType: v.type });
                          onClose();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold"
                      >
                        {t(lang, 'spawn')}
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          if (soloMode && onSoloAction) onSoloAction({ type: 'shop_buy', itemType: 'vehicle', itemId: v.type });
                          else net.send({ type: 'shop_buy', itemType: 'vehicle', itemId: v.type });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold font-mono-num"
                      >
                        ${v.price.toLocaleString()}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {app === 'shop' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {(['hat', 'glasses', 'accessory', 'outfit', 'furniture'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setShopTab(cat)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize ${
                      shopTab === cat ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {SHOP_ITEMS.filter((i) => i.category === shopTab).map((item) => {
                  const list = shopTab === 'furniture' ? profile.ownedFurniture : profile.ownedItems;
                  const owned = list.includes(item.id);
                  return (
                    <div key={item.id} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                      <div className="text-xs font-semibold text-white">{item.label}</div>
                      {owned ? (
                        <button
                          onClick={() => {
                            if (shopTab === 'furniture') return;
                            if (soloMode && onSoloAction) {
                              onSoloAction({ type: 'equip', category: shopTab, value: item.value });
                            } else {
                              const next = { ...profile.customization, [shopTab]: item.value };
                              net.send({ type: 'player_customize', customization: next });
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-bold"
                        >
                          {shopTab === 'furniture' ? t(lang, 'owned') : t(lang, 'equip')}
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            const iType = shopTab === 'furniture' ? 'furniture' : 'item';
                            if (soloMode && onSoloAction) onSoloAction({ type: 'shop_buy', itemType: iType, itemId: item.id });
                            else net.send({ type: 'shop_buy', itemType: iType, itemId: item.id });
                          }}
                          className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 text-[11px] font-bold font-mono-num"
                        >
                          ${item.price}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {app === 'radio' && (() => {
            const st = RADIO_STATIONS[radioState.stationIndex % RADIO_STATIONS.length];
            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 h-full">
                {/* Active deck */}
                <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-mono-num font-bold" style={{ color: st.color }}>
                        FM {st.freq}
                      </span>
                      <span>
                        {radioState.playing ? t(lang, 'radio_live') : t(lang, 'radio_paused')} · {st.bpm} BPM
                      </span>
                    </div>
                    <div className="font-display text-2xl font-bold text-white leading-tight mt-1">{st.name}</div>
                    <div className="text-xs text-slate-300">{st.trackTitle} · {st.genre}</div>
                  </div>

                  {/* Live Web Audio spectrum bars */}
                  <div className="h-14 flex items-end gap-1 px-1">
                    {bars.map((val, i) => (
                      <div
                        key={i}
                        className="flex-1 rounded-t-sm transition-transform duration-75"
                        style={{
                          height: `${Math.round(Math.max(8, val * 100))}%`,
                          backgroundColor: radioState.playing ? st.color : '#334155',
                        }}
                      />
                    ))}
                  </div>

                  {/* Transport controls */}
                  <div className="flex items-center justify-center gap-3">
                    <button
                      onClick={() => radio.prevStation()}
                      className="w-10 h-10 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-white"
                      aria-label="Previous station"
                    >
                      <SkipBack className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => radio.toggle()}
                      className="w-12 h-12 rounded-full flex items-center justify-center text-slate-950 font-bold shadow-lg"
                      style={{ backgroundColor: st.color }}
                      aria-label={radioState.playing ? 'Pause radio' : 'Play radio'}
                    >
                      {radioState.playing ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
                    </button>
                    <button
                      onClick={() => radio.nextStation()}
                      className="w-10 h-10 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-white"
                      aria-label="Next station"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Volume & auto-play */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <Volume2 className="w-4 h-4 text-slate-400 shrink-0" />
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={radioState.volume}
                        onChange={(e) => radio.setVolume(Number(e.target.value))}
                        className="flex-1 accent-amber-400"
                        aria-label={t(lang, 'radio_volume')}
                      />
                      <span className="font-mono-num w-8 text-right">{Math.round(radioState.volume * 100)}%</span>
                    </div>
                    <button
                      onClick={() => radio.setAutoPlayInCar(!radioState.autoPlayInCar)}
                      className={`w-full py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                        radioState.autoPlayInCar
                          ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
                          : 'bg-slate-800 border-slate-700 text-slate-400'
                      }`}
                    >
                      {t(lang, 'radio_auto_car')}: {radioState.autoPlayInCar ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>

                {/* Station tuner list */}
                <div className="space-y-2 overflow-y-auto scroll-thin max-h-[330px] pr-1">
                  {RADIO_STATIONS.map((station, idx) => {
                    const active = idx === radioState.stationIndex;
                    return (
                      <button
                        key={station.id}
                        onClick={() => radio.selectStation(idx)}
                        className={`w-full p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                          active
                            ? 'bg-slate-800 border-amber-400/70'
                            : 'bg-slate-900 border-slate-800 hover:bg-slate-800/80'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-bold" style={{ color: station.color }}>
                              {station.freq}
                            </span>
                            <span className="text-sm font-bold text-white">{station.name}</span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {station.trackTitle} · {station.genre}
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-300 shrink-0">
                          {active && radioState.playing ? t(lang, 'radio_live') : `${station.bpm} BPM`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {app === 'settings' && (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-semibold">{t(lang, 'language')}</span>
                <div className="flex gap-1.5">
                  {(['en', 'uz'] as const).map((l) => (
                    <button
                      key={l}
                      onClick={() => onUpdateSettings({ ...settings, language: l })}
                      className={`px-3 py-1 rounded-lg font-bold uppercase ${
                        settings.language === l ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-300 font-semibold">{t(lang, 'graphics')}</span>
                <div className="flex gap-1">
                  {(['LOW', 'MEDIUM', 'HIGH', 'ULTRA'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      onClick={() => onUpdateSettings({ ...settings, graphics: q })}
                      className={`px-2 py-1 rounded text-[11px] font-bold ${
                        settings.graphics === q ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-300 font-semibold">{t(lang, 'sensitivity')}</span>
                <input
                  type="range"
                  min={0.4}
                  max={2.4}
                  step={0.1}
                  value={settings.sensitivity}
                  onChange={(e) => onUpdateSettings({ ...settings, sensitivity: Number(e.target.value) })}
                  className="w-36 accent-amber-400"
                />
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-300 font-semibold">{t(lang, 'button_size')}</span>
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.05}
                  value={settings.controlScale}
                  onChange={(e) => onUpdateSettings({ ...settings, controlScale: Number(e.target.value) })}
                  className="w-36 accent-amber-400"
                />
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => onUpdateSettings({ ...settings, soundEnabled: !settings.soundEnabled })}
                  className={`px-3 py-1.5 rounded-lg font-semibold ${settings.soundEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                >
                  {t(lang, 'sound')}: {settings.soundEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() => onUpdateSettings({ ...settings, gyroscope: !settings.gyroscope })}
                  className={`px-3 py-1.5 rounded-lg font-semibold ${settings.gyroscope ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                >
                  {t(lang, 'gyroscope')}: {settings.gyroscope ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={onToggleVoice}
                  className={`px-3 py-1.5 rounded-lg font-semibold ${voiceOn ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'}`}
                >
                  {t(lang, 'voice_chat')}: {voiceOn ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={() => {
                    onEditLayout();
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 text-white font-semibold"
                >
                  {t(lang, 'edit_layout')}
                </button>
              </div>

              <div className="border-t border-slate-800 pt-2 flex flex-wrap gap-2">
                <button
                  onClick={() => {
                    const nextW = weather === 'rain' ? 'clear' : 'rain';
                    if (soloMode && onSoloAction) onSoloAction({ type: 'weather', weather: nextW });
                    else net.send({ type: 'weather_set', weather: nextW });
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center gap-1.5"
                >
                  {weather === 'rain' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <CloudRain className="w-3.5 h-3.5 text-sky-400" />}
                  <span>{weather === 'rain' ? t(lang, 'weather_clear') : t(lang, 'weather_rain')}</span>
                </button>
                <button
                  onClick={() => {
                    if (soloMode && onSoloAction) onSoloAction({ type: 'time', timeOfDay: 11 });
                    else net.send({ type: 'time_set', timeOfDay: 11 });
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700"
                >
                  {t(lang, 'day_time')}
                </button>
                <button
                  onClick={() => {
                    if (soloMode && onSoloAction) onSoloAction({ type: 'time', timeOfDay: 18.5 });
                    else net.send({ type: 'time_set', timeOfDay: 18.5 });
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700"
                >
                  {t(lang, 'sunset_time')}
                </button>
                <button
                  onClick={() => {
                    if (soloMode && onSoloAction) onSoloAction({ type: 'time', timeOfDay: 22.5 });
                    else net.send({ type: 'time_set', timeOfDay: 22.5 });
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700"
                >
                  {t(lang, 'night_time')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
