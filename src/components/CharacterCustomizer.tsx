import React, { useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  AccessoryId,
  CharacterModelId,
  GlassesId,
  HatId,
  Language,
  OutfitId,
  PlayerCustomization,
} from '../shared/types';
import { SHIRT_SWATCHES } from '../shared/constants';
import { t } from '../shared/i18n';
import { CrazyLifeEngine } from '../game/gameEngine';

interface Props {
  lang: Language;
  nickname: string;
  customization: PlayerCustomization;
  engine: CrazyLifeEngine | null;
  onSave: (nickname: string, custom: PlayerCustomization) => void;
  onClose: () => void;
}

const MODELS: Array<{ id: CharacterModelId; label: string }> = [
  { id: 'male-a', label: 'Alex' },
  { id: 'male-c', label: 'Timur' },
  { id: 'female-a', label: 'Sara' },
  { id: 'female-c', label: 'Laylo' },
  { id: 'robot', label: 'Robo' },
];

const HATS: HatId[] = ['none', 'cap', 'beanie', 'hardhat', 'chef', 'tophat', 'crown'];
const GLASSES: GlassesId[] = ['none', 'shades', 'nerd', 'visor', 'gold'];
const ACCESSORIES: AccessoryId[] = ['none', 'backpack', 'scarf', 'cape', 'wings'];
const OUTFITS: OutfitId[] = ['casual', 'suit', 'sport', 'worker', 'chef', 'police', 'clown', 'gold'];

export const CharacterCustomizer: React.FC<Props> = ({
  lang,
  nickname: initNick,
  customization: initCustom,
  engine,
  onSave,
  onClose,
}) => {
  const [nick, setNick] = useState(initNick);
  const [custom, setCustom] = useState<PlayerCustomization>(initCustom);
  const dragX = useRef<number | null>(null);

  const patch = (p: Partial<PlayerCustomization>) => {
    const next = { ...custom, ...p };
    setCustom(next);
    engine?.setLocalProfile(nick, next);
  };

  return (
    <div className="fixed inset-0 z-40 pointer-events-none flex justify-between p-4">
      {/* Left transparent drag area to rotate live 3D character */}
      <div
        className="pointer-events-auto flex-1 cursor-grab active:cursor-grabbing"
        onPointerDown={(e) => { dragX.current = e.clientX; }}
        onPointerMove={(e) => {
          if (dragX.current === null) return;
          engine?.rotatePreview(e.clientX - dragX.current);
          dragX.current = e.clientX;
        }}
        onPointerUp={() => { dragX.current = null; }}
        onPointerLeave={() => { dragX.current = null; }}
      />

      {/* Right customization drawer */}
      <div className="pointer-events-auto w-full max-w-[330px] hud-panel rounded-2xl p-4 flex flex-col gap-3 max-h-[calc(100vh-32px)] overflow-y-auto scroll-thin">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-white">{t(lang, 'character')}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="text-[11px] font-semibold text-slate-400">{t(lang, 'nickname')}</label>
          <input
            value={nick}
            maxLength={18}
            onChange={(e) => setNick(e.target.value)}
            className="mt-1 w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-amber-400"
          />
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-400 mb-1.5">{t(lang, 'model_type')}</div>
          <div className="grid grid-cols-5 gap-1">
            {MODELS.map((m) => (
              <button
                key={m.id}
                onClick={() => patch({ model: m.id })}
                className={`py-1.5 rounded-lg text-[11px] font-bold ${
                  custom.model === m.id ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-400 mb-1.5">{t(lang, 'hat')}</div>
          <div className="flex flex-wrap gap-1">
            {HATS.map((h) => (
              <button
                key={h}
                onClick={() => patch({ hat: h })}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                  custom.hat === h ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                }`}
              >
                {h === 'none' ? t(lang, 'none') : h}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-400 mb-1.5">{t(lang, 'glasses')}</div>
          <div className="flex flex-wrap gap-1">
            {GLASSES.map((g) => (
              <button
                key={g}
                onClick={() => patch({ glasses: g })}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                  custom.glasses === g ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                }`}
              >
                {g === 'none' ? t(lang, 'none') : g}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-400 mb-1.5">{t(lang, 'accessory')}</div>
          <div className="flex flex-wrap gap-1">
            {ACCESSORIES.map((a) => (
              <button
                key={a}
                onClick={() => patch({ accessory: a })}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                  custom.accessory === a ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                }`}
              >
                {a === 'none' ? t(lang, 'none') : a}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-400 mb-1.5">{t(lang, 'outfit')}</div>
          <div className="flex flex-wrap gap-1">
            {OUTFITS.map((o) => (
              <button
                key={o}
                onClick={() => patch({ outfit: o })}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                  custom.outfit === o ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300'
                }`}
              >
                {o}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-400 mb-1.5">{t(lang, 'shirt_color')}</div>
          <div className="flex gap-1.5">
            {SHIRT_SWATCHES.map((c) => (
              <button
                key={c}
                onClick={() => patch({ shirtColor: c })}
                className={`w-6 h-6 rounded-full border-2 ${custom.shirtColor === c ? 'border-white scale-110' : 'border-transparent'}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <button
          onClick={() => {
            onSave(nick.trim() || initNick, custom);
            onClose();
          }}
          className="mt-auto w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
        >
          {t(lang, 'save')}
        </button>
      </div>
    </div>
  );
};
