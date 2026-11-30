import React from 'react';
import type { BucketAccent, BucketKind } from '../domain/types';

const CLAY_PILL_BASE =
  'shadow-[0_4px_10px_-4px_rgba(15,23,42,0.22),inset_1px_1px_2px_rgba(255,255,255,0.75)] dark:shadow-[0_5px_10px_-4px_rgba(2,4,14,0.72),inset_1px_1px_2px_rgba(255,255,255,0.14)]';

const ACCENT_STYLES: Record<
  BucketAccent,
  { pill: string; bar: string; ring: string; dot: string }
> = {
  teal: {
    pill: `bg-[#CCF7E6] text-[#075E46] border-white/70 dark:bg-[#164A3D] dark:text-[#6EE7B7] dark:border-emerald-400/25 ${CLAY_PILL_BASE}`,
    bar: 'bg-[#12D6A0]',
    ring: 'stroke-[#12D6A0]',
    dot: 'bg-[#12D6A0]',
  },
  cyan: {
    pill: `bg-[#D1F4FF] text-[#075985] border-white/70 dark:bg-[#133854] dark:text-[#7DD3FC] dark:border-sky-400/25 ${CLAY_PILL_BASE}`,
    bar: 'bg-sky-500',
    ring: 'stroke-sky-500',
    dot: 'bg-sky-500',
  },
  indigo: {
    pill: `bg-[#E5E7FF] text-[#3730A3] border-white/70 dark:bg-[#23255C] dark:text-[#A5B4FC] dark:border-indigo-400/25 ${CLAY_PILL_BASE}`,
    bar: 'bg-indigo-500',
    ring: 'stroke-indigo-500',
    dot: 'bg-indigo-500',
  },
  violet: {
    pill: `bg-[#EDE3FF] text-[#5B21B6] border-white/70 dark:bg-[#2E1E59] dark:text-[#C4B5FD] dark:border-violet-400/25 ${CLAY_PILL_BASE}`,
    bar: 'bg-[#8B5CF6]',
    ring: 'stroke-[#8B5CF6]',
    dot: 'bg-[#8B5CF6]',
  },
  amber: {
    pill: `bg-[#FFF0C2] text-[#92400E] border-white/80 dark:bg-[#473011] dark:text-[#FCD34D] dark:border-amber-400/25 ${CLAY_PILL_BASE}`,
    bar: 'bg-[#FFB020]',
    ring: 'stroke-[#FFB020]',
    dot: 'bg-[#FFB020]',
  },
  orange: {
    pill: `bg-[#FFE6D0] text-[#9A3412] border-white/80 dark:bg-[#482714] dark:text-[#FDBA74] dark:border-orange-400/25 ${CLAY_PILL_BASE}`,
    bar: 'bg-orange-500',
    ring: 'stroke-orange-500',
    dot: 'bg-orange-500',
  },
  emerald: {
    pill: `bg-[#D7FBE6] text-[#166534] border-white/70 dark:bg-[#15452D] dark:text-[#86EFAC] dark:border-emerald-400/25 ${CLAY_PILL_BASE}`,
    bar: 'bg-[#22C55E]',
    ring: 'stroke-[#22C55E]',
    dot: 'bg-[#22C55E]',
  },
  rose: {
    pill: `bg-[#FFE1EA] text-[#9F1239] border-white/70 dark:bg-[#4A192D] dark:text-[#FDA4AF] dark:border-rose-400/25 ${CLAY_PILL_BASE}`,
    bar: 'bg-[#FF5C5C]',
    ring: 'stroke-[#FF5C5C]',
    dot: 'bg-[#FF5C5C]',
  },
};

export function getAccentClasses(color: BucketAccent) {
  return ACCENT_STYLES[color] ?? ACCENT_STYLES.teal;
}

export const KindTag: React.FC<{ kind: BucketKind }> = ({ kind }) => (
  <span
    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${CLAY_PILL_BASE} ${
      kind === 'theory'
        ? 'border-white/75 bg-[#DCF2FF] text-[#0369A1] dark:border-sky-400/25 dark:bg-[#153652] dark:text-[#7DD3FC]'
        : 'border-white/75 bg-[#FFE3F2] text-[#9D174D] dark:border-pink-400/25 dark:bg-[#44193B] dark:text-[#F9A8D4]'
    }`}
  >
    {kind === 'theory' ? 'Theory' : 'Practical'}
  </span>
);
