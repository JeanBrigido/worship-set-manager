'use client';

import { type Mode, allKeys, keyName, noteToPc, parseKey } from '@wsm/theory';
import { useId } from 'react';

const MAJOR = allKeys('major');
const MINOR = allKeys('minor');

/** Round Lining step button, 48 across, with a stroke − or +. */
function StepButton({ label, plus, onClick }: { label: string; plus?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="gtr-press flex h-12 w-12 flex-none items-center justify-center rounded-full bg-gtr-lining text-gtr-ink"
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
        <path d={plus ? 'M6 12h12M12 6v12' : 'M6 12h12'} />
      </svg>
    </button>
  );
}

/**
 * All 24 keys, conventionally spelled, values in ASCII ("Bb", "F#m"): a half
 * step stepper for the tonic and a Major or Minor switch. Minor keys are
 * numbered from the relative major. Sits as a row inside a card.
 */
export function KeySelect({
  value,
  onChange,
  label,
  hint,
}: {
  value: string;
  onChange: (key: string) => void;
  label: string;
  hint?: string;
}) {
  const id = useId();
  const key = parseKey(value) ?? MAJOR[0]!;
  const mode: Mode = key.mode;
  const pc = noteToPc(key.tonic);
  const table = mode === 'major' ? MAJOR : MINOR;

  const pick = (nextPc: number, nextMode: Mode) => {
    const k = (nextMode === 'major' ? MAJOR : MINOR)[((nextPc % 12) + 12) % 12]!;
    const name = keyName(k);
    if (name !== value) onChange(name);
  };

  return (
    <div>
      <div className="flex items-center gap-2">
        <span id={`${id}-label`} className="flex-1 text-[13px] font-semibold text-gtr-muted">
          {label}
        </span>
        <StepButton label={`${label} down a half step`} onClick={() => pick(pc - 1, mode)} />
        <output
          aria-labelledby={`${id}-label`}
          aria-live="polite"
          className="w-[92px] text-center font-display text-[22px] font-extrabold"
        >
          {keyName(table[pc]!, 'unicode')}
        </output>
        <StepButton label={`${label} up a half step`} plus onClick={() => pick(pc + 1, mode)} />
      </div>
      <div role="radiogroup" aria-label="Major or minor" className="relative mt-3 grid h-12 grid-cols-2 rounded-full bg-gtr-rule p-1">
        <span
          aria-hidden="true"
          className="absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-full bg-gtr-card motion-safe:transition-transform motion-safe:duration-[260ms] motion-safe:ease-flick"
          style={{ transform: mode === 'minor' ? 'translateX(100%)' : 'none' }}
        />
        {(['major', 'minor'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => pick(pc, m)}
            className="relative rounded-full text-[15px] font-semibold text-gtr-ink"
          >
            {m === 'major' ? 'Major' : 'Minor'}
          </button>
        ))}
      </div>
      {hint ? <p className="mt-2 text-[13px] text-gtr-muted">{hint}</p> : null}
    </div>
  );
}
