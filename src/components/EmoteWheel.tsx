import React, { useState } from 'react';
import { X } from 'lucide-react';
import { EMOTES } from '../shared/constants';
import { Language } from '../shared/types';
import { t } from '../shared/i18n';

interface Props {
  lang: Language;
  onSelect: (emoteId: string) => void;
  onClose: () => void;
}

export const EmoteWheel: React.FC<Props> = ({ lang, onSelect, onClose }) => {
  const [cat, setCat] = useState<'all' | 'dance' | 'social' | 'funny' | 'action'>('all');
  const list = cat === 'all' ? EMOTES : EMOTES.filter((e) => e.category === cat);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <div className="w-full max-w-[540px] hud-panel rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-display text-xl font-bold text-white">
            {t(lang, 'emote')} ({EMOTES.length})
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['all', 'dance', 'social', 'funny', 'action'] as const).map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize ${
                cat === c ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-2 max-h-[240px] overflow-y-auto scroll-thin pr-1">
          {list.map((em) => (
            <button
              key={em.id}
              onClick={() => {
                onSelect(em.id);
                onClose();
              }}
              className="px-2 py-2.5 rounded-xl bg-slate-900 hover:bg-amber-500 hover:text-slate-950 border border-slate-700 text-xs font-semibold text-slate-100 transition-colors"
            >
              {t(lang, em.labelKey)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
