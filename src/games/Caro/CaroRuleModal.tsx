import { CheckCircle2, ShieldAlert, X } from 'lucide-react';
import React from 'react';
import { useLanguage } from '../../context/LanguageContext';

interface CaroRuleModalProps {
  open: boolean;
  onClose: () => void;
}

type MiniCell = 'X' | 'O' | null;

const MiniBoardRow: React.FC<{
  cells: MiniCell[];
  edgeLeft?: boolean;
  highlightWin?: boolean;
}> = ({ cells, edgeLeft, highlightWin }) => (
  <div className="flex items-center gap-1">
    {edgeLeft && (
      <div
        className="h-9 w-2 rounded-sm bg-[#111217]"
        title="Board edge"
        aria-hidden="true"
      />
    )}
    <div className="flex items-center rounded-lg border border-[#111217]/20 bg-[#DFE5EB]/55 p-1 gap-1">
      {cells.map((cell, idx) => (
        <div
          key={idx}
          className={`flex h-8 w-8 items-center justify-center rounded-md border text-sm font-extrabold font-mono ${
            cell === 'X'
              ? highlightWin
                ? 'border-[#EF223C] bg-[#EF223C] text-white'
                : 'border-[#EF223C]/40 bg-white text-[#EF223C]'
              : cell === 'O'
              ? 'border-[#111217]/30 bg-[#111217] text-white'
              : 'border-dashed border-[#111217]/25 bg-white/70 text-[#111217]/30'
          }`}
        >
          {cell ?? ''}
        </div>
      ))}
    </div>
  </div>
);

export const CaroRuleModal: React.FC<CaroRuleModalProps> = ({ open, onClose }) => {
  const { t } = useLanguage();

  if (!open) return null;

  return (
    <div
      className="animate-overlay fixed inset-0 z-[60] flex items-center justify-center bg-[#111217]/60 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="caro-rule-title"
    >
      <div className="animate-dialog flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col rounded-2xl border border-[#111217]/15 bg-white p-4 shadow-xl sm:max-h-[calc(100dvh-2rem)] sm:p-6">
        <div className="flex shrink-0 items-start justify-between gap-4">
          <h2 id="caro-rule-title" className="text-lg font-bold text-[#111217] sm:text-xl">
            {t.caroRuleModalTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="-m-1 rounded-lg p-2.5 text-[#111217]/60 hover:bg-[#DFE5EB] hover:text-[#111217] cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
        <p className="text-sm leading-relaxed text-[#111217]/80">
          {t.caroRuleModalIntro}
        </p>

        <div className="mt-5 space-y-4">
          {/* Case 1: Win */}
          <div className="rounded-xl border border-emerald-600/25 bg-emerald-50/40 p-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{t.caroRuleCase1Title}</span>
            </div>
            <p className="mt-1 text-xs text-[#111217]/75">{t.caroRuleCase1Desc}</p>
            <div className="mt-2.5 flex justify-start overflow-x-auto">
              <MiniBoardRow cells={['O', 'X', 'X', 'X', 'X', 'X', null]} highlightWin />
            </div>
          </div>

          {/* Case 2: Blocked by 2 opponents */}
          <div className="rounded-xl border border-[#EF223C]/25 bg-[#EF223C]/5 p-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#EF223C]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{t.caroRuleCase2Title}</span>
            </div>
            <p className="mt-1 text-xs text-[#111217]/75">{t.caroRuleCase2Desc}</p>
            <div className="mt-2.5 flex justify-start overflow-x-auto">
              <MiniBoardRow cells={['O', 'X', 'X', 'X', 'X', 'X', 'O']} />
            </div>
          </div>

          {/* Case 3: Blocked by edge + opponent */}
          <div className="rounded-xl border border-[#EF223C]/25 bg-[#EF223C]/5 p-3.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#EF223C]">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{t.caroRuleCase3Title}</span>
            </div>
            <p className="mt-1 text-xs text-[#111217]/75">{t.caroRuleCase3Desc}</p>
            <div className="mt-2.5 flex justify-start overflow-x-auto">
              <MiniBoardRow edgeLeft cells={['X', 'X', 'X', 'X', 'X', 'O']} />
            </div>
          </div>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[#111217]/75">
          {t.caroRuleExtra}
        </p>

        </div>

        <div className="mt-4 flex shrink-0 justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-[#EF223C] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#d41c34] cursor-pointer sm:w-auto sm:py-2.5"
          >
            {t.caroGotIt}
          </button>
        </div>
      </div>
    </div>
  );
};
