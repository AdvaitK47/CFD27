import React, { useEffect, useState } from 'react';

type CashMode = 'offer' | 'straight' | 'ask';

interface CashAdjustmentInputProps {
  /** Positive = User offers cash to Rival; 0 = Straight Swap; Negative = User asks cash from Rival */
  signedOfferToRival: number;
  onChangeSignedOfferToRival: (next: number) => void;
  userShortCode: string;
  userPurseCr: number;
  rivalShortCode: string;
  rivalPurseCr: number;
  compact?: boolean;
}

export const CashAdjustmentInput: React.FC<CashAdjustmentInputProps> = ({
  signedOfferToRival,
  onChangeSignedOfferToRival,
  userShortCode,
  userPurseCr,
  rivalShortCode,
  rivalPurseCr,
  compact = false,
}) => {
  const derivedMode: CashMode =
    signedOfferToRival > 0.001
      ? 'offer'
      : signedOfferToRival < -0.001
      ? 'ask'
      : 'straight';

  const [mode, setMode] = useState<CashMode>(derivedMode);
  const [textVal, setTextVal] = useState<string>(
    Math.abs(signedOfferToRival) > 0.001
      ? Math.abs(signedOfferToRival).toFixed(2).replace(/\.?0+$/, '')
      : ''
  );

  // Sync mode/text if parent resets cash to 0 externally (e.g., after trade submission)
  useEffect(() => {
    if (Math.abs(signedOfferToRival) <= 0.001) {
      if (mode !== 'straight' && textVal !== '' && Number(textVal) !== 0) {
        // Parent explicitly cleared cash to 0 after trade submit
        setMode('straight');
        setTextVal('');
      }
    } else if (signedOfferToRival > 0.001) {
      setMode('offer');
      const formatted = signedOfferToRival.toString();
      if (Number(textVal) !== signedOfferToRival) {
        setTextVal(formatted);
      }
    } else {
      setMode('ask');
      const abs = Math.abs(signedOfferToRival);
      if (Number(textVal) !== abs) {
        setTextVal(abs.toString());
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedOfferToRival]);

  const applyMode = (nextMode: CashMode) => {
    setMode(nextMode);
    if (nextMode === 'straight') {
      setTextVal('');
      onChangeSignedOfferToRival(0);
      return;
    }
    const existing = Number(textVal);
    const amount = Number.isFinite(existing) && existing > 0 ? existing : 1;
    setTextVal(String(amount));
    onChangeSignedOfferToRival(nextMode === 'offer' ? amount : -amount);
  };

  const applyAmount = (nextAmount: number) => {
    const clean = Math.max(0, Number(nextAmount.toFixed(2)));
    setTextVal(clean > 0 ? String(clean) : '');
    if (mode === 'offer') {
      onChangeSignedOfferToRival(clean);
    } else if (mode === 'ask') {
      onChangeSignedOfferToRival(-clean);
    }
  };

  const handleInputChange = (raw: string) => {
    setTextVal(raw);
    if (raw.trim() === '') {
      onChangeSignedOfferToRival(0);
      return;
    }
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const rounded = Number(parsed.toFixed(2));
    onChangeSignedOfferToRival(mode === 'offer' ? rounded : -rounded);
  };

  const currentAbs =
    textVal.trim() === '' ? 0 : Math.max(0, parseFloat(textVal) || 0);
  const exceedsCap =
    mode === 'offer'
      ? currentAbs > userPurseCr + 0.001
      : mode === 'ask'
      ? currentAbs > rivalPurseCr + 0.001
      : false;

  return (
    <div
      className={`rounded border border-slate-700 bg-slate-900/85 ${
        compact ? 'p-2.5' : 'p-3.5'
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-extrabold tracking-wide text-slate-300 uppercase">
          Cash Adjustment
        </span>
        <span
          className={`font-mono-num font-black ${
            mode === 'offer'
              ? 'text-amber-300'
              : mode === 'ask'
              ? 'text-emerald-400'
              : 'text-slate-400'
          }`}
        >
          {mode === 'offer'
            ? `${userShortCode} pays ${rivalShortCode} ₹${currentAbs.toFixed(2)} Cr`
            : mode === 'ask'
            ? `${rivalShortCode} pays ${userShortCode} ₹${currentAbs.toFixed(2)} Cr`
            : 'Straight Swap (₹0 Cr)'}
        </span>
      </div>

      {/* 3-Button Toggle Bar */}
      <div className="grid grid-cols-3 gap-1 rounded border border-slate-700 bg-slate-950 p-1">
        {(
          [
            { id: 'offer', label: 'Offer Cash' },
            { id: 'straight', label: 'Straight Swap (₹0)' },
            { id: 'ask', label: 'Ask Cash' },
          ] as const
        ).map((btn) => {
          const active = mode === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => applyMode(btn.id)}
              className={`rounded-xs px-2 py-1.5 text-[10px] font-extrabold tracking-wide transition ${
                active
                  ? btn.id === 'offer'
                    ? 'bg-amber-400 text-slate-950 shadow-2xs'
                    : btn.id === 'ask'
                    ? 'bg-emerald-500 text-slate-950 shadow-2xs'
                    : 'bg-[#FEFCE8] text-slate-950 shadow-2xs'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {btn.label}
            </button>
          );
        })}
      </div>

      {mode !== 'straight' && (
        <div className="mt-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {/* Typable Rupee Input */}
            <div className="flex items-center rounded border border-slate-600 bg-slate-950 px-2.5 py-1.5 focus-within:border-emerald-400">
              <span className="font-mono-num text-xs font-extrabold text-slate-400">
                ₹
              </span>
              <input
                type="number"
                min={0}
                step="0.25"
                inputMode="decimal"
                placeholder="0.00"
                value={textVal}
                onChange={(e) => handleInputChange(e.target.value)}
                aria-label={mode === 'offer' ? 'Offer Cash Amount in Cr' : 'Ask Cash Amount in Cr'}
                className="w-24 bg-transparent px-1.5 text-right font-mono-num text-sm font-black text-white outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="font-mono-num text-xs font-extrabold text-slate-400">
                Cr
              </span>
            </div>

            {/* Quick-Adjust Chips */}
            <div className="flex flex-wrap items-center gap-1">
              {[0.5, 1, 5].map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => applyAmount(currentAbs + delta)}
                  className="rounded border border-slate-700 bg-slate-800 px-2 py-1 font-mono-num text-[10px] font-bold text-slate-200 transition hover:border-slate-500 hover:bg-slate-700"
                >
                  +{delta} Cr
                </button>
              ))}
              <button
                type="button"
                onClick={() => applyAmount(0)}
                className="rounded border border-slate-700 bg-slate-800/70 px-2 py-1 text-[10px] font-bold text-slate-300 transition hover:bg-slate-700 hover:text-white"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Inline Purse Cap Hint */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
            <span className="text-slate-400">
              {mode === 'offer' ? (
                <>
                  Available Purse:{' '}
                  <strong className="font-mono-num text-slate-200">
                    ₹{userPurseCr.toFixed(2)} Cr
                  </strong>
                </>
              ) : (
                <>
                  {rivalShortCode} Max Purse:{' '}
                  <strong className="font-mono-num text-slate-200">
                    ₹{rivalPurseCr.toFixed(2)} Cr
                  </strong>
                </>
              )}
            </span>
            {exceedsCap && (
              <span className="font-bold text-amber-300">
                Exceeds available purse cap
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
