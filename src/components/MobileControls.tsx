import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Backpack,
  Camera,
  Car,
  ChevronLeft,
  ChevronRight,
  Hand,
  Lightbulb,
  Mic,
  MicOff,
  Siren,
  Smile,
  Smartphone,
  Volume2,
  Wrench,
  Zap,
} from 'lucide-react';
import { CrazyLifeEngine, HudSnapshot } from '../game/gameEngine';
import { GameSettings } from '../shared/types';
import { t } from '../shared/i18n';

interface Props {
  engine: CrazyLifeEngine | null;
  hud: HudSnapshot;
  settings: GameSettings;
  editingLayout: boolean;
  onFinishEdit: () => void;
  onUpdateSettings: (next: GameSettings) => void;
  onOpenPhone: () => void;
  onOpenEmote: () => void;
  onOpenInventory: () => void;
  voiceOn: boolean;
  onToggleVoice: () => void;
}

export const MobileControls: React.FC<Props> = ({
  engine,
  hud,
  settings,
  editingLayout,
  onFinishEdit,
  onUpdateSettings,
  onOpenPhone,
  onOpenEmote,
  onOpenInventory,
  voiceOn,
  onToggleVoice,
}) => {
  const lang = settings.language;
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyTouchId = useRef<number | null>(null);
  const lookTouch = useRef<{ id: number; x: number; y: number } | null>(null);
  const dragBtnRef = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number } | null>(null);

  const btnStyle = (id: string): React.CSSProperties => {
    const custom = settings.customButtons[id] || { dx: 0, dy: 0, scale: 1 };
    return {
      transform: `translate(${custom.dx}px, ${custom.dy}px) scale(${custom.scale * settings.controlScale})`,
      opacity: settings.buttonOpacity,
    };
  };

  const startBtnDrag = (id: string, e: React.PointerEvent) => {
    if (!editingLayout) return;
    e.stopPropagation();
    const cur = settings.customButtons[id] || { dx: 0, dy: 0, scale: 1 };
    dragBtnRef.current = { id, sx: e.clientX, sy: e.clientY, ox: cur.dx, oy: cur.dy };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const moveBtnDrag = (id: string, e: React.PointerEvent) => {
    if (!editingLayout || dragBtnRef.current?.id !== id) return;
    const dx = dragBtnRef.current.ox + (e.clientX - dragBtnRef.current.sx);
    const dy = dragBtnRef.current.oy + (e.clientY - dragBtnRef.current.sy);
    onUpdateSettings({
      ...settings,
      customButtons: {
        ...settings.customButtons,
        [id]: { ...(settings.customButtons[id] || { scale: 1 }), dx, dy },
      },
    });
  };

  const endBtnDrag = () => {
    dragBtnRef.current = null;
  };

  // Left virtual joystick handlers
  const handleJoyStart = (e: React.TouchEvent) => {
    if (editingLayout) return;
    const touch = e.changedTouches[0];
    joyTouchId.current = touch.identifier;
    updateJoystick(touch.clientX, touch.clientY);
  };

  const handleJoyMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const tItem = e.changedTouches[i];
      if (tItem.identifier === joyTouchId.current) {
        updateJoystick(tItem.clientX, tItem.clientY);
      }
    }
  };

  const handleJoyEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId.current) {
        joyTouchId.current = null;
        setJoyKnob({ x: 0, y: 0 });
        if (engine) {
          engine.touchInput.moveX = 0;
          engine.touchInput.moveY = 0;
        }
      }
    }
  };

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el || !engine) return;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const maxR = r.width * 0.42;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    engine.touchInput.moveX = dx / maxR;
    engine.touchInput.moveY = -dy / maxR;
  };

  // Right-side look drag zone (supports mouse & touch)
  const onLookDown = (e: React.PointerEvent) => {
    if (editingLayout) return;
    if ((e.target as HTMLElement).closest('button')) return;
    lookTouch.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onLookMove = (e: React.PointerEvent) => {
    if (!lookTouch.current || lookTouch.current.id !== e.pointerId || !engine) return;
    const dx = e.clientX - lookTouch.current.x;
    const dy = e.clientY - lookTouch.current.y;
    lookTouch.current.x = e.clientX;
    lookTouch.current.y = e.clientY;
    engine.applyLookDelta(dx, dy);
  };
  const onLookUp = (e: React.PointerEvent) => {
    if (lookTouch.current?.id === e.pointerId) lookTouch.current = null;
  };

  const inCar = Boolean(hud.inVehicle);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Invisible full-right look drag pad */}
      <div
        className="pointer-events-auto absolute top-14 right-0 bottom-0 left-[38%]"
        onPointerDown={onLookDown}
        onPointerMove={onLookMove}
        onPointerUp={onLookUp}
        onPointerCancel={onLookUp}
      />

      {/* Vehicle Speedometer Dashboard (smooth slide-in + speed-responsive pulse + damage HP bar) */}
      {inCar && (() => {
        const maxKmh = Math.max(40, Math.round((hud.inVehicle?.maxSpeed ?? 25) * 3.6));
        const pct = Math.min(100, Math.round((hud.speedKmh / maxKmh) * 100));
        const hp = Math.max(0, Math.min(100, Math.round(hud.vehicleHealth ?? 100)));
        const isFast = hud.speedKmh >= 70;
        const isMoving = hud.speedKmh > 2;
        const isWrecked = hud.vehicleWrecked || hp <= 0;
        return (
          <div className="pointer-events-none fixed bottom-2 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
            {isWrecked && (
              <div className="pointer-events-auto hud-slide-down px-3 py-1 rounded-full bg-rose-600/95 border border-rose-300 text-white text-[11px] font-extrabold tracking-wider flex items-center gap-2 shadow-lg">
                <span>{t(lang, 'wrecked')}</span>
                <button
                  onClick={() => engine?.repairCurrentVehicle()}
                  className="px-2 py-0.5 rounded-full bg-white text-rose-700 text-[10px] font-bold flex items-center gap-1"
                >
                  <Wrench className="w-3 h-3" />
                  <span>{t(lang, 'repair')} (K)</span>
                </button>
              </div>
            )}
            <div
              className={`hud-panel rounded-t-2xl px-5 py-2 flex flex-col gap-1.5 min-w-[225px] transition-colors duration-200 ${
                isWrecked || isFast ? 'hud-speed-card-fast' : 'hud-speed-card'
              }`}
            >
              <div className="flex items-center justify-between gap-5">
                <div className="text-center min-w-[48px]">
                  <div
                    className={`font-mono-num text-2xl font-bold leading-none transition-colors duration-200 ${
                      isWrecked || isFast ? 'text-rose-400' : 'text-amber-400'
                    } ${isMoving ? 'hud-speed-num-active' : ''}`}
                  >
                    {hud.speedKmh}
                  </div>
                  <div className="text-[10px] text-slate-400">{t(lang, 'speed')}</div>
                </div>
                {hud.fpsMode === 'first' && (
                  <div
                    className="w-11 h-11 rounded-full border-4 border-slate-400/80 flex items-center justify-center transition-transform duration-75"
                    style={{ transform: `rotate(${-(hud.inVehicle?.steer ?? 0) * 65}deg)` }}
                  >
                    <div className="w-full h-1 bg-slate-300/80" />
                  </div>
                )}
                <div className="text-right">
                  <div className="text-xs text-slate-200 font-semibold font-mono-num">{hud.inVehicle?.plate}</div>
                  <div className="text-[10px] text-slate-400 uppercase tracking-wide">{hud.inVehicle?.type}</div>
                </div>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    isFast ? 'bg-rose-400' : pct > 45 ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.max(4, pct)}%` }}
                />
              </div>
              {/* Vehicle Health / Damage Bar */}
              <div className="flex items-center gap-2 text-[10px]">
                <span className="font-bold text-slate-400 w-9">{t(lang, 'car_hp')}</span>
                <div className="flex-1 h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      hp > 60 ? 'bg-emerald-400' : hp > 30 ? 'bg-amber-400' : 'bg-rose-500'
                    }`}
                    style={{ width: `${hp}%` }}
                  />
                </div>
                <span
                  className={`font-mono-num font-bold w-8 text-right ${
                    hp > 60 ? 'text-emerald-300' : hp > 30 ? 'text-amber-300' : 'text-rose-400'
                  }`}
                >
                  {hp}%
                </span>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Layout editor top banner */}
      {editingLayout && (
        <div className="pointer-events-auto fixed top-16 left-1/2 -translate-x-1/2 hud-panel rounded-xl px-4 py-2 flex items-center gap-3 z-40">
          <span className="text-xs font-semibold text-amber-300">{t(lang, 'edit_layout')}</span>
          <button
            onClick={() => onUpdateSettings({ ...settings, customButtons: {}, controlScale: 1 })}
            className="px-3 py-1 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-semibold"
          >
            {t(lang, 'reset_layout')}
          </button>
          <button
            onClick={onFinishEdit}
            className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
          >
            {t(lang, 'done_editing')}
          </button>
        </div>
      )}

      {/* LEFT SIDE: Movement joystick (on foot) OR steering buttons (in car) */}
      {!inCar ? (
        <div
          ref={joyBaseRef}
          onTouchStart={handleJoyStart}
          onTouchMove={handleJoyMove}
          onTouchEnd={handleJoyEnd}
          onTouchCancel={handleJoyEnd}
          className="pointer-events-auto absolute bottom-5 left-5 w-28 h-28 rounded-full border-2 border-slate-200/35 bg-slate-950/45 flex items-center justify-center"
          style={{ opacity: settings.buttonOpacity }}
        >
          <div
            className="w-12 h-12 rounded-full bg-amber-400/80 border-2 border-white/70"
            style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
          />
        </div>
      ) : (
        <div className="pointer-events-auto absolute bottom-5 left-5 flex items-center gap-3">
          <button
            onPointerDown={() => { if (engine) engine.touchInput.steer = 1; }}
            onPointerUp={() => { if (engine) engine.touchInput.steer = 0; }}
            onPointerLeave={() => { if (engine) engine.touchInput.steer = 0; }}
            className="hud-btn w-16 h-16 rounded-2xl flex items-center justify-center text-white"
            aria-label="Steer Left"
          >
            <ChevronLeft className="w-8 h-8" />
          </button>
          <button
            onPointerDown={() => { if (engine) engine.touchInput.steer = -1; }}
            onPointerUp={() => { if (engine) engine.touchInput.steer = 0; }}
            onPointerLeave={() => { if (engine) engine.touchInput.steer = 0; }}
            className="hud-btn w-16 h-16 rounded-2xl flex items-center justify-center text-white"
            aria-label="Steer Right"
          >
            <ChevronRight className="w-8 h-8" />
          </button>
        </div>
      )}

      {/* RIGHT SIDE: Action cluster (movable & scalable) */}
      <div className="pointer-events-none absolute bottom-4 right-4 flex flex-col items-end gap-2">
        {/* Quick utility row */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onPointerDown={(e) => startBtnDrag('voice', e)}
            onPointerMove={(e) => moveBtnDrag('voice', e)}
            onPointerUp={endBtnDrag}
            onClick={() => !editingLayout && onToggleVoice()}
            style={btnStyle('voice')}
            className={`hud-btn w-10 h-10 rounded-xl flex items-center justify-center ${voiceOn ? 'text-emerald-400 border-emerald-400/70' : 'text-slate-300'}`}
            title={voiceOn ? t(lang, 'voice_on') : t(lang, 'voice_off')}
          >
            {voiceOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>
          <button
            onPointerDown={(e) => startBtnDrag('cam', e)}
            onPointerMove={(e) => moveBtnDrag('cam', e)}
            onPointerUp={endBtnDrag}
            onClick={() => !editingLayout && engine?.toggleCameraView()}
            style={btnStyle('cam')}
            className="hud-btn w-10 h-10 rounded-xl flex items-center justify-center text-slate-200"
            title={t(lang, 'camera')}
          >
            <Camera className="w-4 h-4" />
          </button>
          <button
            onPointerDown={(e) => startBtnDrag('emote', e)}
            onPointerMove={(e) => moveBtnDrag('emote', e)}
            onPointerUp={endBtnDrag}
            onClick={() => !editingLayout && onOpenEmote()}
            style={btnStyle('emote')}
            className="hud-btn w-10 h-10 rounded-xl flex items-center justify-center text-amber-300"
            title={t(lang, 'emote')}
          >
            <Smile className="w-4 h-4" />
          </button>
          <button
            onPointerDown={(e) => startBtnDrag('bag', e)}
            onPointerMove={(e) => moveBtnDrag('bag', e)}
            onPointerUp={endBtnDrag}
            onClick={() => !editingLayout && onOpenInventory()}
            style={btnStyle('bag')}
            className="hud-btn w-10 h-10 rounded-xl flex items-center justify-center text-sky-300"
            title={t(lang, 'inventory')}
          >
            <Backpack className="w-4 h-4" />
          </button>
          <button
            onPointerDown={(e) => startBtnDrag('phone', e)}
            onPointerMove={(e) => moveBtnDrag('phone', e)}
            onPointerUp={endBtnDrag}
            onClick={() => !editingLayout && onOpenPhone()}
            style={btnStyle('phone')}
            className="hud-btn px-3 h-10 rounded-xl flex items-center gap-1.5 text-xs font-bold text-amber-300 border-amber-400/50"
          >
            <Smartphone className="w-4 h-4" />
            <span>{t(lang, 'phone')}</span>
          </button>
        </div>

        {/* Main controls row */}
        {!inCar ? (
          <div className="pointer-events-auto flex items-end gap-2">
            <button
              onPointerDown={(e) => {
                startBtnDrag('crouch', e);
                if (!editingLayout && engine) engine.touchInput.crouch = !engine.touchInput.crouch;
              }}
              onPointerMove={(e) => moveBtnDrag('crouch', e)}
              onPointerUp={endBtnDrag}
              style={btnStyle('crouch')}
              className={`hud-btn w-12 h-12 rounded-xl flex flex-col items-center justify-center text-[10px] font-semibold ${hud.crouching ? 'border-amber-400 text-amber-300' : 'text-slate-200'}`}
            >
              <ArrowDown className="w-4 h-4" />
              <span>{t(lang, 'crouch')}</span>
            </button>
            <button
              onPointerDown={(e) => {
                startBtnDrag('run', e);
                if (!editingLayout && engine) engine.touchInput.sprint = !engine.touchInput.sprint;
              }}
              onPointerMove={(e) => moveBtnDrag('run', e)}
              onPointerUp={endBtnDrag}
              style={btnStyle('run')}
              className={`hud-btn w-12 h-12 rounded-xl flex flex-col items-center justify-center text-[10px] font-semibold ${hud.sprinting ? 'border-amber-400 text-amber-300' : 'text-slate-200'}`}
            >
              <Zap className="w-4 h-4" />
              <span>{t(lang, 'run')}</span>
            </button>
            <button
              onPointerDown={(e) => startBtnDrag('ragdoll', e)}
              onPointerMove={(e) => moveBtnDrag('ragdoll', e)}
              onPointerUp={endBtnDrag}
              onClick={() => !editingLayout && engine?.triggerRagdoll()}
              style={btnStyle('ragdoll')}
              className="hud-btn w-12 h-12 rounded-xl flex flex-col items-center justify-center text-[10px] font-semibold text-rose-300"
            >
              <span className="text-xs font-bold">R</span>
              <span>{t(lang, 'ragdoll')}</span>
            </button>
            {(hud.nearVehicle || hud.nearProp || hud.heldProp) && (
              <button
                onPointerDown={(e) => startBtnDrag('interact', e)}
                onPointerMove={(e) => moveBtnDrag('interact', e)}
                onPointerUp={endBtnDrag}
                onClick={() => !editingLayout && engine?.interact()}
                style={btnStyle('interact')}
                className="hud-btn w-14 h-14 rounded-2xl flex flex-col items-center justify-center text-[10px] font-bold bg-amber-500/85 text-slate-950 border-amber-300"
              >
                {hud.nearVehicle ? <Car className="w-5 h-5" /> : <Hand className="w-5 h-5" />}
                <span>{hud.nearVehicle ? t(lang, 'drive_car') : hud.heldProp ? t(lang, 'drop') : t(lang, 'interact')}</span>
              </button>
            )}
            {hud.heldProp && (
              <button
                onClick={() => !editingLayout && engine?.dropOrThrow(true)}
                className="hud-btn w-13 h-13 rounded-2xl flex flex-col items-center justify-center text-[10px] font-bold text-orange-300 border-orange-400/60"
              >
                <span>F</span>
                <span>{t(lang, 'throw')}</span>
              </button>
            )}
            <button
              onPointerDown={(e) => {
                startBtnDrag('jump', e);
                if (!editingLayout) engine?.jump();
              }}
              onPointerMove={(e) => moveBtnDrag('jump', e)}
              onPointerUp={endBtnDrag}
              style={btnStyle('jump')}
              className="hud-btn w-16 h-16 rounded-2xl flex flex-col items-center justify-center text-[11px] font-bold text-white"
            >
              <ArrowUp className="w-6 h-6" />
              <span>{t(lang, 'jump')}</span>
            </button>
          </div>
        ) : (
          <div className="pointer-events-auto flex items-end gap-2">
            {hud.vehicleHealth < 100 && (
              <button
                onClick={() => engine?.repairCurrentVehicle()}
                className="hud-btn w-12 h-12 rounded-xl flex flex-col items-center justify-center text-[10px] text-emerald-300 border-emerald-400/60 font-bold"
              >
                <Wrench className="w-4 h-4" />
                <span>{t(lang, 'repair')}</span>
              </button>
            )}
            {hud.inVehicle?.type.startsWith('police') && (
              <button
                onClick={() => engine?.toggleSiren()}
                className={`hud-btn w-12 h-12 rounded-xl flex flex-col items-center justify-center text-[10px] font-bold transition-colors ${
                  hud.sirenOn
                    ? 'bg-blue-600/90 border-red-400 text-white animate-pulse'
                    : 'text-blue-300 border-blue-400/50'
                }`}
              >
                <Siren className="w-4 h-4" />
                <span>{t(lang, 'siren')}</span>
              </button>
            )}
            <button
              onClick={() => engine?.honk()}
              className="hud-btn w-12 h-12 rounded-xl flex flex-col items-center justify-center text-[10px] text-amber-300 font-semibold"
            >
              <Volume2 className="w-4 h-4" />
              <span>{t(lang, 'horn')}</span>
            </button>
            <button
              onClick={() => engine?.toggleLights()}
              className="hud-btn w-12 h-12 rounded-xl flex flex-col items-center justify-center text-[10px] text-sky-300 font-semibold"
            >
              <Lightbulb className="w-4 h-4" />
              <span>{t(lang, 'lights')}</span>
            </button>
            <button
              onClick={() => engine?.interact()}
              className="hud-btn w-13 h-12 rounded-xl flex flex-col items-center justify-center text-[10px] text-rose-300 font-bold"
            >
              <Car className="w-4 h-4" />
              <span>{t(lang, 'exit_car')}</span>
            </button>
            <button
              onPointerDown={() => { if (engine) engine.touchInput.throttle = -1; }}
              onPointerUp={() => { if (engine) engine.touchInput.throttle = 0; }}
              onPointerLeave={() => { if (engine) engine.touchInput.throttle = 0; }}
              className="hud-btn w-14 h-16 rounded-2xl bg-rose-600/70 border-rose-400/70 flex items-center justify-center text-xs font-bold text-white"
            >
              BRK
            </button>
            <button
              onPointerDown={() => { if (engine) engine.touchInput.throttle = 1; }}
              onPointerUp={() => { if (engine) engine.touchInput.throttle = 0; }}
              onPointerLeave={() => { if (engine) engine.touchInput.throttle = 0; }}
              className="hud-btn w-16 h-20 rounded-2xl bg-emerald-600/75 border-emerald-400/80 flex items-center justify-center text-xs font-bold text-white"
            >
              GAS
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
